const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Feedback = require("../models/Feedback");
const Project = require("../models/Project");
const { reportUrl } = require("../services/reporter-link");

const id = () => new mongoose.Types.ObjectId();
const userId = id(), member = id(), address = "private@example.invalid";
let mongo, server, base, project, row, path;
test.before(async () => {
  process.env.INTEGRATION_ENCRYPTION_KEY = "a".repeat(64);
  process.env.FRONTEND_URL = "https://example.invalid/";
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const app = express();
  app.use(express.json());
  app.use("/reports", require("../routes/reports"));
  app.use("/outcomes", (req, res, next) => { req.user = { id: userId }; next(); }, require("../routes/outcomes"));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  await mongo?.stop();
});
test.beforeEach(async () => {
  project = await Project.create({ userId, name: "Example", appearance: { launcher: { label: address } }, members: [{ userId: member, role: "viewer" }],
    fields: ["email", "text", "textarea"].map(type => ({ type, label: type })) });
  row = await Feedback.create({ projectId: project._id, subscriptionEmail: address,
    formAnswers: { [project.fields[0]._id]: address, [project.fields[1]._id]: "private", [project.fields[2]._id]: "Search " + address },
    outcome: { state: "fixed", decidedAt: new Date(), owner: "private", note: address } });
  path = "/reports/" + reportUrl(row._id).split("/").pop();
});
async function request(url = path, body, method = "POST") {
  const result = await fetch(base + url, { method: body ? method : "GET", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (url.startsWith("/reports")) assert.equal(result.headers.get("cache-control"), "no-store");
  const text = await result.text();
  if (url.startsWith("/reports")) assert.doesNotMatch(text, /private|@|owner|issue/i);
  return { status: result.status, data: JSON.parse(text) };
}

test("only a valid link shows the main answer and GET never submits a verdict", async () => {
  assert.ok(reportUrl(row._id).startsWith("https://example.invalid/r/"));
  for (const answer of ["yes", "no"]) {
    const { status, data } = await request(path + "?answer=" + answer);
    assert.equal(status, 200);
    assert.equal(data.message, "Search [email]");
    assert.equal(data.canVerify, true);
    assert.equal(data.verdict, null);
  }
  const bad = await request(path.replace(String(row._id), String(id())));
  assert.equal(bad.status, 404);
  assert.deepEqual(await request(path.slice(0, -1) + (path.endsWith("a") ? "b" : "a")), bad);
  await Project.deleteOne({ _id: project._id });
  assert.deepEqual(await request(), bad);
  await Feedback.deleteOne({ _id: row._id });
  assert.deepEqual(await request(), bad);
});

test("only one verdict wins, denial returns to the inbox and preserves the reason", async () => {
  for (const body of [{}, { fixed: 1 }, { fixed: false, note: "x".repeat(1001) }, { fixed: true, owner: "x" }]) {
    assert.equal((await request(path + "/verdict", body)).status, 400);
  }
  const submit = () => request(path + "/verdict", { fixed: false, note: "Still broken" });
  const results = await Promise.all([submit(), submit()]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const { data } = await request();
  assert.equal(data.status, "received");
  assert.equal(data.verdict.note, "Still broken");
  assert.equal(data.canVerify, false);
  assert.deepEqual(data.history.map(h => h.event), ["denied"]);
  assert.equal((await request("/outcomes/" + project._id)).data.counts.open, 1);
});

test("a team decision between read and submit invalidates the verdict", async t => {
  const original = Feedback.findOneAndUpdate;
  t.mock.method(Feedback, "findOneAndUpdate", function (...args) {
    const query = original.apply(this, args);
    query.pre(async () => { await Feedback.updateOne({ _id: row._id }, { $set: { "outcome.decidedAt": new Date(0) } }); });
    return query;
  });
  assert.equal((await request(path + "/verdict", { fixed: true })).status, 409);
  assert.equal((await request()).data.verdict, null);
});

test("planned dates and assignees are scoped, and bulk changes cap history", async () => {
  const url = "/outcomes/" + project._id;
  const patch = body => request(url + "/" + row._id, body, "PATCH");
  const today = new Date().toISOString().slice(0, 10);
  for (const dueAt of ["2025-02-30", "1999-01-01", "2100-01-01", 42, today.slice(0, 4) + "-02-31"]) {
    assert.equal((await patch({ state: "planned", dueAt })).status, 400);
  }
  assert.equal((await patch({ state: "declined", dueAt: today })).status, 400);
  assert.equal((await patch({ state: "planned", ownerId: id() })).status, 400);
  for (const ownerId of [member, userId]) {
    const { data } = await patch({ state: "planned", dueAt: today, ownerId, note: "$subscriptionEmail" });
    assert.equal(data.item.ownerId, String(ownerId));
    assert.equal(data.item.dueAt, today + "T00:00:00.000Z");
    assert.equal(data.item.outcome.note, "$subscriptionEmail");
  }
  await Feedback.updateOne({ _id: row._id }, { $set: { history: Array(50).fill({ event: "planned", at: new Date() }) } });
  for (const state of ["declined", "open", "fixed"]) {
    assert.equal((await request(url, { state, feedbackIds: [row._id] }, "PATCH")).status, 200);
  }
  const saved = await Feedback.findById(row._id);
  assert.equal(saved.history.length, 50);
  assert.deepEqual(saved.history.slice(-3).map(h => h.event), ["declined", "reopened", "fixed"]);
  assert.equal(saved.outcome.dueAt, undefined);
  assert.equal(saved.outcome.ownerId, undefined);
  const result = await request(path + "/verdict", { fixed: true });
  assert.equal(result.data.history.at(-1).event, "confirmed");
  assert.equal(result.data.canVerify, false);
  assert.equal(result.data.verdict.answer, "yes");
});

test("bulk edits keep dates and owners unless they are replaced", async () => {
  const url = "/outcomes/" + project._id;
  const late = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
  const one = body => request(url + "/" + row._id, body, "PATCH");
  const bulk = body => request(url, { ...body, feedbackIds: [row._id] }, "PATCH");
  const saved = async () => (await Feedback.findById(row._id).lean()).outcome;
  await one({ state: "planned", dueAt: late, ownerId: member });
  await one({ state: "planned", note: "edited" });
  assert.equal((await saved()).dueAt.toISOString().slice(0, 10), late);
  await bulk({ state: "fixed" });
  assert.equal((await saved()).dueAt, undefined);
  assert.equal(String((await saved()).ownerId), String(member));
  assert.equal((await bulk({ state: "planned", dueAt: late, ownerId: member })).status, 200);
  assert.equal((await saved()).dueAt.toISOString().slice(0, 10), late);
  await one({ state: "planned", dueAt: null, ownerId: null });
  assert.equal((await saved()).dueAt, undefined);
  assert.equal((await saved()).ownerId, undefined);
});

test("automatic shipping and a second fix each send just one verifiable link", async t => {
  const { processShippedUpdates } = require("../services/feedback-subscriptions");
  Object.assign(process.env, { EMAIL_TRANSPORT: "resend", RESEND_API_KEY: "fake", FROM_EMAIL: "sender@example.invalid" });
  const fetchLocal = global.fetch, mail = [];
  t.mock.method(global, "fetch", async (url, options) => {
    if (url.startsWith(base)) return fetchLocal(url, options);
    mail.push(JSON.parse(options.body).text);
    return { ok: true };
  });
  await Feedback.updateOne({ _id: row._id }, { $unset: { outcome: 1, fixRound: 1 } });
  project.shippingUpdatesEnabled = true;
  project.workbenchIssues = [{ title: "private title", status: "done", responseIds: [row._id] }];
  await project.save();
  const worker = () => processShippedUpdates(project);
  await worker();
  assert.equal((await request()).data.canVerify, true);
  assert.equal((await request(path + "/verdict", { fixed: false })).status, 200);
  await worker();
  assert.equal(mail.length, 1);
  const fix = () => request(`/outcomes/${project._id}/${row._id}`, { state: "fixed", notify: true }, "PATCH");
  await Promise.all([fix(), fix()]);
  project.workbenchIssues.push({ title: "private", status: "done", responseIds: [row._id] });
  await Promise.all([worker(), fix()]);
  assert.equal(mail.length, 2);
  for (const text of mail) {
    assert.doesNotMatch(text, /private/);
    assert.ok(text.includes("Did this fix it?"));
    for (const answer of ["yes", "no"]) assert.ok(text.includes(reportUrl(row._id) + "?answer=" + answer));
  }
  assert.equal((await Feedback.findById(row._id)).fixRound, 2);
  assert.equal((await request()).data.canVerify, true);
});

test("late automatic delivery cannot reserve or mark the next fix", async t => {
  const { processShippedUpdates } = require("../services/feedback-subscriptions");
  Object.assign(process.env, { EMAIL_TRANSPORT: "resend", RESEND_API_KEY: "", FROM_EMAIL: "sender@example.invalid" });
  await Feedback.updateOne({ _id: row._id }, { $unset: { outcome: 1 } });
  project.shippingUpdatesEnabled = true;
  project.workbenchIssues = [{ title: "private", status: "done", responseIds: [row._id] }];
  await project.save();
  await processShippedUpdates(project);
  assert.equal((await request()).data.status, "received");

  const fetchLocal = global.fetch;
  let attempts = 0;
  t.mock.method(global, "fetch", async (url, options) => {
    if (url.startsWith(base)) return fetchLocal(url, options);
    attempts++;
    return { ok: attempts > 1, status: 429 };
  });
  process.env.RESEND_API_KEY = "fake";
  const fix = () => request(`/outcomes/${project._id}/${row._id}`, { state: "fixed", notify: true }, "PATCH");
  let first;
  await processShippedUpdates(project, async () => {
    await request(path + "/verdict", { fixed: false });
    first = await fix();
  });
  assert.equal(first.data.notification, "failed");
  assert.equal((await Feedback.findById(row._id)).shippedIssueIds.length, 0);
  assert.equal((await fix()).data.notification, "sent");
  assert.equal((await fix()).data.notification, "skipped");
  assert.equal(attempts, 2);
});
