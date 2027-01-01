const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const User = require("../models/User");
const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const Screenshot = require("../models/Screenshot");
const Delivery = require("../models/WebhookDelivery");
const Run = require("../models/PullRequestRun");
const { Entry } = require("../models/PublicPage");
const { periods, expireResponses, runRetention } = require("../services/retention");
const { resetFeedback } = require("../services/project-lifecycle");

const day = 86400000;
const ago = days => new Date(Date.now() - days * day);
const models = [User, Project, Feedback, Screenshot, Delivery, Run, Entry];
let mongo, server, base, owner, editor;

test.before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri());
  await Promise.all(models.map(model => model.init()));
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.user = { id: req.headers["x-user"] }; next(); });
  app.use("/projects", require("../routes/projects"));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}/projects`;
});
test.after(async () => { server.close(); await mongoose.disconnect(); await mongo.stop(); });
test.beforeEach(async () => {
  await Promise.all(models.map(model => model.deleteMany({})));
  [owner, editor] = await User.create(["owner", "editor"].map(name => ({ firebaseUid: name, email: `${name}@example.com` })));
});

const create = (data = {}) => Project.create({
  userId: owner._id, name: "Product", fields: [{ type: "text", label: "Feedback" }],
  members: [{ userId: editor._id, role: "editor" }], ...data,
});
const respond = (project, days, data = {}) => Feedback.create({ projectId: project._id, formAnswers: { a: "Words" }, timestamp: ago(days), ...data });
const call = (project, user, { days, query } = {}) => fetch(`${base}/${project._id}/retention${query === undefined ? "" : `?days=${query}`}`, {
  method: query === undefined ? "PUT" : "GET", headers: { "x-user": String(user._id), "Content-Type": "application/json" },
  ...(query === undefined && { body: JSON.stringify({ days }) }),
});

test("only responses past the period go, and every copy goes with them", async () => {
  const project = await create({
    retentionDays: 90, feedbackSummary: { tldr: "Old words" }, summaryLock: "late", summaryLockUntil: ago(-1),
    workbenchIssues: [{ title: "Old" }, { title: "Recent" }],
    notifications: {
      recap: { enabled: true, pending: { highlights: ["Old words"] }, lockToken: "late" },
      email: { enabled: true, since: ago(95), pendingUntil: ago(91), pendingSummary: { tldr: "Old words" }, lockToken: "late" },
      slack: { enabled: true, since: ago(1), pendingSummary: { tldr: "New words" }, lockToken: "working" },
    },
  });
  const [oldIssue, recentIssue] = project.workbenchIssues;
  const old = await respond(project, 91, { issueIds: [oldIssue._id] });
  const recent = await respond(project, 89, { issueIds: [recentIssue._id] });
  await Project.updateOne({ _id: project._id }, { $set: {
    "workbenchIssues.0.responseIds": [old._id, recent._id], "workbenchIssues.1.responseIds": [recent._id],
  } });
  for (const row of [old, recent]) {
    await Screenshot.create({ _id: row._id, projectId: project._id, contentType: "image/png", encrypted: "x" });
    await Delivery.create({ _id: String(row._id), projectId: project._id, event: { feedback: { id: String(row._id), text: "Words" } } });
  }
  for (const issue of [oldIssue, recentIssue]) await Entry.create({ projectId: project._id, issueId: issue._id, title: issue.title, quotes: ["Words"] });
  const run = await Run.create({ projectId: project._id, userId: owner._id, issueId: oldIssue._id, acceptance: "Works", status: "shipped", active: false,
    evidence: { reports: [{ text: "Old", createdAt: old.timestamp }, { text: "Recent", createdAt: recent.timestamp }] } });

  assert.equal(await expireResponses(project._id), 1);

  for (const model of [Feedback, Screenshot]) assert.deepEqual((await model.find().lean()).map(row => String(row._id)), [String(recent._id)]);
  assert.deepEqual((await Delivery.find().lean()).map(row => row._id), [String(recent._id)]);
  const saved = await Project.findById(project._id).select("+workbenchIssues +summaryLock").lean();
  assert.deepEqual(saved.workbenchIssues.map(issue => issue.responseIds.map(String)), [[String(recent._id)], [String(recent._id)]]);
  assert.equal(saved.feedbackSummary, null);
  assert.equal(saved.summaryLock, undefined);
  assert.equal(saved.feedbackGeneration, 1);
  for (const channel of ["recap", "email"]) for (const key of ["pending", "pendingSummary", "lockToken"]) assert.equal(saved.notifications[channel][key], undefined);
  assert.equal(saved.notifications.email.enabled, true);
  assert.equal(saved.notifications.slack.lockToken, "working");
  assert.equal(saved.notifications.slack.pendingSummary.tldr, "New words");
  assert.deepEqual((await Entry.find().sort({ _id: 1 }).lean()).map(entry => entry.quotes), [[], ["Words"]]);
  assert.deepEqual((await Run.findById(run._id).lean()).evidence.reports.map(report => report.text), ["Recent"]);

  assert.equal(await expireResponses(project._id), 0);
  assert.equal((await Project.findById(project._id)).feedbackGeneration, 1);
});

test("the hourly run clears large backlogs and never touches projects that keep everything", async () => {
  const keeps = await create();
  const clears = await create({ retentionDays: 30 });
  const rows = project => Array.from({ length: 1100 }, () => ({ projectId: project._id, formAnswers: { a: "Words" }, timestamp: ago(800) }));
  await Feedback.insertMany([...rows(keeps), ...rows(clears)]);
  await runRetention();
  assert.equal(await Feedback.countDocuments({ projectId: clears._id }), 0);
  assert.equal(await Feedback.countDocuments({ projectId: keeps._id }), 1100);
});

test("the owner sees what will go before choosing, and can go back to keeping everything", async () => {
  const project = await create();
  await respond(project, 100);
  await respond(project, 100, { outcome: { state: "fixed", decidedAt: ago(99) } });
  await respond(project, 10);
  assert.deepEqual(await (await call(project, owner, { query: 90 })).json(), { responses: 2, waiting: 1 });
  assert.equal(await Feedback.countDocuments(), 3);
  assert.deepEqual(await (await call(project, owner, { days: 90 })).json(), { retentionDays: 90, deleted: 2 });
  assert.equal(await Feedback.countDocuments(), 1);
  assert.deepEqual(await (await call(project, owner, { days: null })).json(), { retentionDays: null, deleted: 0 });
  assert.equal((await Project.findById(project._id)).retentionDays, undefined);
});

test("editors and strangers can't change it, and only listed periods are accepted", async () => {
  const project = await create();
  await respond(project, 1000);
  for (const user of [editor, { _id: new mongoose.Types.ObjectId() }]) {
    assert.equal((await call(project, user, { days: 30 })).status, 404);
    assert.equal((await call(project, user, { query: 30 })).status, 404);
  }
  for (const days of [0, 1, -30, "30", 31, undefined, { $gt: 0 }]) assert.equal((await call(project, owner, { days })).status, 400);
  assert.equal((await call(project, owner, { query: "1" })).status, 400);
  assert.equal(await Feedback.countDocuments(), 1);
  assert.deepEqual(Project.schema.path("retentionDays").options.enum, periods);
});

test("resetting a project also clears the reports saved with its pull requests", async () => {
  const project = await create();
  await Run.create({ projectId: project._id, userId: owner._id, issueId: new mongoose.Types.ObjectId(), acceptance: "Works", status: "shipped", active: false,
    evidence: { reports: [{ text: "Words", createdAt: ago(1) }] } });
  await resetFeedback({ _id: project._id, userId: owner._id });
  assert.equal((await Run.findOne().lean()).evidence.reports.length, 0);
});
