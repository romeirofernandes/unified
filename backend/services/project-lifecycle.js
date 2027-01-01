const { enqueue } = require("./webhook-worker");
const WebhookDelivery = require("../models/WebhookDelivery");
const mongoose = require("mongoose");
const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const Screenshot = require("../models/Screenshot");
const { cleanPins } = require("./pins");
const { cleanContext, readScreenshot } = require("./report-context");
const { encryptBuffer } = require("./secret-storage");
const User = require("../models/User");
const { validateAnswers } = require("./submission-answers");
const unavailable = () => Object.assign(new Error("Project not found or account deletion in progress."), { status: 404 });

async function lockOwner(userId, session) {
  const owner = await User.findOneAndUpdate({ _id: userId, deleting: { $ne: true } }, { $inc: { writeVersion: 1 } }, { session });
  if (!owner) throw unavailable();
}
async function createProject(data) {
  return mongoose.connection.transaction(async (session) => {
    await lockOwner(data.userId, session);
    const [project] = await Project.create([data], { session });
    return project;
  });
}
// The words matter more than the picture, so a picture that can't be stored is left out.
function encryptedScreenshot(value) {
  const image = readScreenshot(value);
  if (!image) return;
  try { return { contentType: image.contentType, encrypted: encryptBuffer(image.bytes) }; }
  catch (error) { console.error("Screenshot left out:", error.message); }
}
async function submitFeedback(filter, answers, subscriptionEmail, report) {
  subscriptionEmail = require("./feedback-subscriptions").validateSubscription(subscriptionEmail);
  const save = queue => mongoose.connection.transaction(async (session) => {
    // Both submission and deletion write this document, forcing one to retry.
    const project = await Project.findOneAndUpdate(filter, { $inc: { writeVersion: 1 } }, { returnDocument: "after", session });
    if (!project) throw unavailable();
    await lockOwner(project.userId, session);
    const formAnswers = validateAnswers(project.fields, answers);
    const context = project.capture?.details ? cleanContext(report?.context) : undefined;
    const image = project.capture?.screenshot ? encryptedScreenshot(report?.screenshot) : undefined;
    const [feedback] = await Feedback.create([{
      pins: project.capture?.pins ? cleanPins(report?.pins) : [],
      projectId: project._id, formAnswers, context, hasScreenshot: !!image,
      subscriptionEmail: project.shippingUpdatesEnabled ? subscriptionEmail : undefined,
    }], { session });
    if (image) await Screenshot.create([{
      _id: feedback._id, projectId: project._id, ...image,
    }], { session });
    if (queue) {
      try { await enqueue(project, [feedback], "feedback.created", session); }
      catch (error) { error.outboxFailed = true; throw error; }
    }
    return feedback;
  });
  try { return await save(true); }
  catch (error) {
    if (!error.outboxFailed) throw error;
    // An outbox write can abort the transaction. Save the report even then.
    return save(false);
  }
}
async function deleteProject(filter) {
  return mongoose.connection.transaction(async (session) => {
    const project = await Project.findOneAndDelete(filter, { session });
    if (!project) return false;
    await require("./public-page").removePage(project._id, session);
    await require("../models/Invite").deleteMany({ projectId: project._id }, { session });
    await require("../models/ApiToken").deleteMany({ projectId: project._id }, { session });
    await Feedback.deleteMany({ projectId: project._id }, { session });
    await WebhookDelivery.deleteMany({ projectId: project._id }, { session });
    await Screenshot.deleteMany({ projectId: project._id }, { session });
    await require("../models/PullRequestRun").deleteMany({ projectId: project._id }, { session });
    await require("../models/PullRequestConnection").deleteMany({ projectId: project._id }, { session });
    await require("../models/RepositoryBlob").deleteMany({ projectId: project._id }, { session });
    return true;
  });
}
async function resetFeedback(filter) {
  return mongoose.connection.transaction(async session => {
    const now = new Date();
    const project = await Project.findOneAndUpdate(filter, {
      $inc: { writeVersion: 1, feedbackGeneration: 1 },
      $set: { feedbackSummary: null },
      $unset: { summaryLock: 1, summaryLockUntil: 1 },
    }, { returnDocument: "after", session });
    if (!project) throw unavailable();
    await lockOwner(project.userId, session);
    await require("./public-page").clearQuotes(project._id, session);
    const { deletedCount } = await Feedback.deleteMany({ projectId: project._id }, { session });
    await WebhookDelivery.deleteMany({ projectId: project._id }, { session });
    await Screenshot.deleteMany({ projectId: project._id }, { session });
    await require("../models/PullRequestRun").updateMany({ projectId: project._id, "evidence.reports.0": { $exists: true } }, { $set: { "evidence.reports": [] } }, { session });
    await Project.updateOne({ _id: project._id, "workbenchIssues.0": { $exists: true } }, { $set: { "workbenchIssues.$[].responseIds": [] } }, { session });
    const set = {}, unset = { "notifications.recap.pending": 1, "notifications.recap.lockToken": 1, "notifications.recap.lockUntil": 1 };
    for (const channel of ["slack", "email", "discord"]) {
      const prefix = `notifications.${channel}`;
      set[`${prefix}.since`] = now;
      set[`${prefix}.nextRunAt`] = new Date(now.getTime() + (project.notifications?.[channel]?.cadence === "hourly" ? 3600000 : 86400000));
      set[`${prefix}.lastCount`] = 0;
      set[`${prefix}.error`] = "";
      for (const key of ["lockToken", "lockUntil", "pendingUntil", "pendingSummary", "lastSummaryHash"]) unset[`${prefix}.${key}`] = 1;
    }
    await Project.updateOne({ _id: project._id }, { $set: set, $unset: unset }, { session });
    return { deletedCount, feedbackGeneration: project.feedbackGeneration };
  });
}
async function deleteAccount(uid, idToken, removeIdentity = require("./firebase-identity").deleteIdentity) {
  const user = await User.findOneAndUpdate({ firebaseUid: uid }, { $set: { deleting: true } }, { returnDocument: "after" });
  if (user) {
    const projects = await Project.find({ userId: user._id }).select("_id").lean();
    for (const project of projects) await deleteProject({ _id: project._id, userId: user._id });
    await Project.updateMany({ "members.userId": user._id }, { $pull: { members: { userId: user._id } } });
    await require("../models/Invite").deleteMany({ invitedBy: user._id });
    await require("../models/GitHubAccess").deleteMany({ userId: user._id });
  }
  // Keep the tombstone until both systems finish, so a failed request is resumable.
  await removeIdentity(idToken);
  if (user) await User.deleteOne({ _id: user._id, deleting: true });
}
module.exports = { lockOwner, createProject, submitFeedback, resetFeedback, deleteProject, deleteAccount };
