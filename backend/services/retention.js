const mongoose = require("mongoose");
const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const Screenshot = require("../models/Screenshot");
const WebhookDelivery = require("../models/WebhookDelivery");
const PullRequestRun = require("../models/PullRequestRun");
const { clearQuotes } = require("./public-page");

const periods = [30, 90, 180, 365, 730];
const batchSize = 500;
const cutoffFor = (days, now) => new Date(+now - days * 86400000);

async function expired(projectId, days, now = new Date()) {
  const old = { projectId, timestamp: { $lt: cutoffFor(days, now) } };
  const [responses, waiting] = await Promise.all([Feedback.countDocuments(old), Feedback.countDocuments({ ...old, outcome: null })]);
  return { responses, waiting };
}

// Everything that repeats a response goes with it: pictures, queued webhooks, quotes, summaries and unsent digests.
async function expireBatch(projectId, now) {
  return mongoose.connection.transaction(async session => {
    // The period is read here, so switching it off stops the next batch.
    const project = await Project.findOneAndUpdate({ _id: projectId, retentionDays: { $in: periods } },
      { $inc: { writeVersion: 1 } }, { returnDocument: "after", session }).select("+workbenchIssues").lean();
    if (!project) return 0;
    const cutoff = cutoffFor(project.retentionDays, now);
    const rows = await Feedback.find({ projectId, timestamp: { $lt: cutoff } }).sort({ timestamp: 1 }).limit(batchSize)
      .select("issueIds").session(session).lean();
    if (!rows.length) return 0;
    const ids = rows.map(row => row._id);
    const gone = new Set(ids.map(String));
    const issueIds = rows.flatMap(row => row.issueIds || []);
    for (const issue of project.workbenchIssues || []) {
      if (issue.responseIds?.some(id => gone.has(String(id)))) issueIds.push(issue._id);
    }
    await Feedback.deleteMany({ projectId, _id: { $in: ids } }, { session });
    await Screenshot.deleteMany({ projectId, _id: { $in: ids } }, { session });
    await WebhookDelivery.deleteMany({ projectId, "event.feedback.id": { $in: [...gone] } }, { session });
    await clearQuotes(projectId, session, issueIds);
    await PullRequestRun.updateMany({ projectId, "evidence.reports.createdAt": { $lt: cutoff } },
      { $pull: { "evidence.reports": { createdAt: { $lt: cutoff } } } }, { session });
    // Dropping the locks stops work that already read these responses from saving or sending them.
    const unset = { summaryLock: 1, summaryLockUntil: 1 };
    for (const key of ["pending", "lockToken", "lockUntil"]) unset[`notifications.recap.${key}`] = 1;
    for (const channel of ["slack", "email", "discord"]) {
      if (!(project.notifications?.[channel]?.since < cutoff)) continue;
      for (const key of ["pendingSummary", "lockToken", "lockUntil"]) unset[`notifications.${channel}.${key}`] = 1;
    }
    await Project.updateOne({ _id: projectId }, {
      $set: { feedbackSummary: null }, $inc: { feedbackGeneration: 1 }, $unset: unset,
      ...(project.workbenchIssues?.length && { $pull: { "workbenchIssues.$[].responseIds": { $in: ids } } }),
    }, { session });
    return ids.length;
  });
}

async function expireResponses(projectId, now = new Date()) {
  let deleted = 0;
  for (;;) {
    const project = await Project.findOne({ _id: projectId, retentionDays: { $in: periods } }).select("retentionDays").lean();
    if (!project || !await Feedback.exists({ projectId, timestamp: { $lt: cutoffFor(project.retentionDays, now) } })) return deleted;
    deleted += await expireBatch(projectId, now);
  }
}

async function runRetention(now = new Date()) {
  const projects = Project.find({ retentionDays: { $in: periods } }).select("_id").lean().cursor();
  for await (const { _id } of projects) {
    // One project that can't be cleared must not hold up the rest.
    try { await expireResponses(_id, now); }
    catch { console.error("Old responses could not be deleted. Trying again in an hour."); }
  }
}

function startRetentionWorker() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await runRetention(); }
    catch { console.error("Retention scan failed."); }
    finally { running = false; }
  };
  const timer = setInterval(tick, 3600000);
  timer.unref();
  void tick();
}

module.exports = { periods, expired, expireResponses, runRetention, startRetentionWorker };
