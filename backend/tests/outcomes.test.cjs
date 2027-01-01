const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Feedback = require("../models/Feedback");
const Project = require("../models/Project");
const { processShippedUpdates, validateSubscription } = require("../services/feedback-subscriptions");

const id = () => new mongoose.Types.ObjectId();
const userId = id(), recipient = "opt-in@example.invalid";
const localFetch = global.fetch;
let mongo, server, base, project, mail, send;
test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([Feedback.init(), Project.init()]);
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.user = { id: req.headers["x-user"] || userId }; next(); });
  app.use("/outcomes", require("../routes/outcomes"));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}/outcomes`;
  global.fetch = async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    mail.push(JSON.parse(options.body));
    return send();
  };
});
test.after(async () => {
  global.fetch = localFetch;
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  await mongo?.stop();
});
test.beforeEach(async () => {
  Object.assign(process.env, { FROM_EMAIL: "sender@example.invalid", RESEND_API_KEY: "fake", EMAIL_TRANSPORT: "resend" });
  mail = [];
  send = () => ({ ok: true });
  project = await Project.create({ userId, name: "Product\r\nBcc: test", shippingUpdatesEnabled: true,
    fields: [{ type: "text", label: "Message" }, { type: "email", label: "Email" }] });
});
const create = data => Feedback.create({ projectId: project._id, formAnswers: { text: "Feedback" }, ...data });
async function request(path = "", body, status = 200, user = userId) {
  const result = await localFetch(`${base}/${project._id}${path}`, {
    method: body ? "PATCH" : "GET", headers: { "Content-Type": "application/json", "x-user": String(user) },
    body: JSON.stringify(body),
  });
  const text = await result.text();
  assert.equal(result.status, status, text);
  assert.ok(!text.toLowerCase().includes(recipient));
  return JSON.parse(text);
}
const fixed = { state: "fixed", note: "Search works again.", owner: "Support", notify: true };

test("open, decided and all cursors break ties and traverse the missing decision dates", async () => {
  const timestamp = new Date();
  const rows = await Feedback.insertMany(Array.from({ length: 96 }, (_, i) => ({
    projectId: project._id, timestamp, formAnswers: { text: String(i) },
    ...(i < 35 && { outcome: { state: "planned", decidedAt: timestamp } }),
  })));
  const ids = rows.map(row => String(row._id)).sort();
  for (const [query, expected] of [["", ids.slice(35)], ["state=planned", ids.slice(0, 35).reverse()],
    ["state=all", [...ids.slice(0, 35).reverse(), ...ids.slice(35).reverse()]]]) {
    const seen = [];
    let cursor;
    do {
      const page = await request(`?${query}${cursor ? "&cursor=" + cursor : ""}`);
      assert.deepEqual(page.counts, { open: 61, planned: 35, fixed: 0, declined: 0 });
      assert.equal(page.items.length, Math.min(30, expected.length - seen.length));
      seen.push(...page.items.map(item => item._id));
      cursor = page.nextCursor;
    } while (cursor);
    assert.deepEqual(seen, expected);
  }
});

test("strict inputs, ownership and project scoping apply to all reads and writes", async () => {
  const row = await create(), path = "/" + row._id, ids = [row._id];
  const foreign = await create({ projectId: id() });
  for (const query of ["?state=no", "?state=open&state=all", "?cursor=bad", "?state=all&cursor=open.0." + id(), "?unknown=1"]) await request(query, undefined, 400);
  for (const body of [{}, { state: "all" }, { ...fixed, owner: "x".repeat(81) }, { ...fixed, note: "x".repeat(1001) },
    { ...fixed, notify: 1 }, { ...fixed, owner: null }, { ...fixed, note: {} }, { ...fixed, notifiedAt: "now" }]) await request(path, body, 400);
  for (const feedbackIds of [[], ids.concat(ids), ["bad"], [123], Array.from({ length: 101 }, id)]) await request("", { state: "open", feedbackIds }, 400);
  const bulk = { state: "fixed", feedbackIds: ids };
  await request("", { ...bulk, notify: true }, 400);
  await request("/bad", fixed, 400);
  await request("/" + foreign._id, fixed, 404);
  for (const [url, body] of [[""], [path, fixed], ["", bulk]]) await request(url, body, 404, id());
  assert.equal((await request("", { ...bulk, feedbackIds: [row._id, foreign._id] })).updated, 1);
  assert.equal((await Feedback.findById(foreign._id)).outcome, undefined);
});

test("only explicit fixed replies send, with private fields omitted and both issue link directions", async () => {
  const issueId = id();
  const row = await create({ subscriptionEmail: recipient, issueIds: [issueId],
    formAnswers: { text: "Search " + recipient.toUpperCase(), [project.fields[1]._id]: "private" } });
  const path = "/" + row._id;
  project.workbenchIssues = [{ _id: issueId, title: "Search" }, { title: "Index", responseIds: [row._id] },
    { title: "Hidden", responseIds: [row._id], deleted: true }];
  await project.save();
  const [item] = (await request()).items;
  assert.deepEqual(Object.keys(item).sort(), ["_id", "canReply", "context", "createdAt", "dueAt", "formAnswers", "hasScreenshot", "issues", "outcome", "ownerId", "pins", "proposal", "verdict"]);
  assert.deepEqual(item.formAnswers, { text: "Search [email]" });
  assert.equal(item.outcome, null);
  assert.equal(item.createdAt, row.timestamp.toISOString());
  assert.deepEqual(item.issues.map(issue => issue.title), ["Search", "Index"]);
  assert.deepEqual(Object.keys(item.issues[0]).sort(), ["_id", "status", "title"]);
  for (const state of ["planned", "declined", "open", "fixed"]) {
    const result = await request(path, { ...fixed, state, notify: state !== "fixed" });
    assert.equal(result.notification, "skipped");
    assert.equal(result.item.canReply, true);
    assert.equal(result.counts[state], 1);
  }
  assert.equal(mail.length, 0);
  const result = await request(path, fixed);
  assert.equal(result.notification, "sent");
  assert.equal(result.item.outcome.owner, fixed.owner);
  assert.ok(result.item.outcome.notifiedAt);
  assert.equal(mail[0].html, undefined);
  assert.ok(mail[0].text.includes(fixed.note));
  assert.doesNotMatch(mail[0].subject, /[\r\n]/);
  assert.deepEqual(mail[0].to, [recipient]);
  const retry = await request(path, fixed);
  assert.equal(retry.notification, "skipped");
  assert.equal(retry.item.outcome.notifiedAt, result.item.outcome.notifiedAt);
  assert.equal((await request(path, { state: "open" })).item.outcome, null);
  assert.equal((await request(path, fixed)).notification, "skipped");
  assert.equal(mail.length, 1);
});

test("bulk changes, missing delivery configuration and absent opt-in never email", async () => {
  const row = await create({ subscriptionEmail: recipient });
  const anonymous = await create({ formAnswers: { [project.fields[1]._id]: recipient } });
  const feedbackIds = [row._id, anonymous._id];
  for (const state of ["planned", "fixed", "open"]) {
    const result = await request("", { state, feedbackIds, owner: "Support" });
    assert.equal(result.updated, 2);
    assert.equal(result.counts[state], 2);
  }
  const unsubscribed = await request("/" + anonymous._id, fixed);
  assert.equal(unsubscribed.item.canReply, false);
  assert.equal(unsubscribed.notification, "skipped");
  process.env.RESEND_API_KEY = "";
  const disabled = await request("/" + row._id, fixed);
  assert.equal(disabled.item.canReply, false);
  assert.equal(disabled.notification, "skipped");
  assert.equal(mail.length, 0);
  for (const invalid of ["a,b@example.invalid", "a@example.invalid\r\n", "a\0@example.invalid"]) assert.throws(() => validateSubscription(invalid));
});

test("failed email preserves the decision, only explicit rejections retry", async () => {
  for (const status of [429, 500]) {
    const row = await create({ subscriptionEmail: recipient });
    send = () => ({ ok: false, status });
    const result = await request("/" + row._id, fixed);
    assert.equal(result.notification, "failed");
    assert.equal(result.item.outcome.notifiedAt, null);
    assert.equal((await Feedback.findById(row._id)).outcome.note, fixed.note);
    send = () => ({ ok: true });
    const retry = await request("/" + row._id, fixed);
    assert.equal(retry.notification, status === 429 ? "sent" : "skipped");
  }
  assert.equal(mail.length, 3);
});

test("automatic shipping and fixed replies share reservations in either order and concurrently", async () => {
  for (const order of ["manual", "worker", "race"]) {
    const row = await create({ subscriptionEmail: recipient });
    project.workbenchIssues = [{ title: "Search", status: "done", responseIds: [row._id] }];
    await project.save();
    const before = mail.length;
    const worker = () => processShippedUpdates(project);
    const manual = () => request("/" + row._id, fixed);
    if (order === "manual") await manual();
    if (order === "worker") await worker();
    await Promise.all([worker(), manual(), manual()]);
    await worker();
    assert.equal(mail.length, before + 1);
    assert.deepEqual((await Feedback.findById(row._id)).shippedIssueIds.map(String), [String(project.workbenchIssues[0]._id)]);
  }
});

test("legacy uncertain shipping attempts suppress a second message even without a shipped marker", async () => {
  const { deliverOnce } = require("../services/deliver-once");
  const issueId = id();
  const row = await create({ subscriptionEmail: recipient, issueIds: [issueId] });
  assert.equal(row.toJSON().subscriptionEmail, undefined);
  project.workbenchIssues = [{ _id: issueId, title: "Search", responseIds: [row._id] }];
  await project.save();
  const batchId = `shipped:${project._id}:${issueId}:${row._id}`;
  await assert.rejects(deliverOnce({ batchId }, async () => { throw new Error("Timeout"); }), { deliveryUncertain: true });
  assert.equal((await request("/" + row._id, fixed)).notification, "skipped");
  assert.equal(mail.length, 0);
});

test("open orders by creation, decisions order by decision time, and a bulk edit accepts 100 responses", async () => {
  const earlier = new Date(1000), later = new Date(2000);
  const rows = await Feedback.insertMany(Array.from({ length: 100 }, (_, i) => ({
    projectId: project._id, timestamp: i === 1 ? earlier : later, formAnswers: { text: String(i) },
    ...(i >= 2 && { outcome: { state: "declined", decidedAt: i === 2 ? later : earlier } }),
  })));
  assert.deepEqual((await request()).items.map(item => item.formAnswers.text), ["1", "0"]);
  const first = await request("?state=declined");
  assert.equal(first.items[0].formAnswers.text, "2");
  assert.equal(first.counts.declined, 98);
  const result = await request("", { feedbackIds: rows.map(row => row._id), state: "planned", note: "x".repeat(1000), owner: "y".repeat(80) });
  assert.equal(result.updated, 100);
  assert.deepEqual(result.counts, { open: 0, fixed: 0, declined: 0, planned: 100 });
});

test("a fixed reply excludes shipping even if reconciliation links a done issue during the patch", async t => {
  const row = await create({ subscriptionEmail: recipient });
  const original = Feedback.findOneAndUpdate;
  t.mock.method(Feedback, "findOneAndUpdate", function (...args) {
    const query = original.apply(this, args);
    query.pre(async () => {
      project.workbenchIssues = [{ title: "Search", status: "done", responseIds: [row._id] }];
      await project.save();
      await Feedback.updateOne({ _id: row._id }, { $set: { issueIds: [project.workbenchIssues[0]._id] } });
    });
    return query;
  });
  assert.equal((await request("/" + row._id, fixed)).notification, "sent");
  await processShippedUpdates(project);
  assert.equal(mail.length, 1);
  assert.deepEqual((await Feedback.findById(row._id)).shippedIssueIds.map(String), [String(project.workbenchIssues[0]._id)]);
});

test("a delivery ledger failure before sending releases claims for a retry", async t => {
  const row = await create({ subscriptionEmail: recipient });
  t.mock.method(require("../models/DigestDelivery"), "create", async () => { throw new Error("Database unavailable"); }, { times: 1 });
  assert.equal((await request("/" + row._id, fixed)).notification, "failed");
  assert.equal(mail.length, 0);
  assert.equal((await request("/" + row._id, fixed)).notification, "sent");
  assert.equal(mail.length, 1);
});

test("legacy mixed answers cannot expose subscription addresses", async () => {
  const row = await create({ subscriptionEmail: recipient, formAnswers: {
    list: [recipient, { address: recipient }], object: { [recipient]: true }, text: "Search", score: 4,
  } });
  for (const item of [(await request()).items[0], (await request("/" + row._id, { state: "planned" })).item]) {
    assert.deepEqual(item.formAnswers, { text: "Search", score: 4 });
  }
});

test("worker rechecks a planned or declined outcome at reservation time", async t => {
  const original = Feedback.updateOne;
  for (const state of ["planned", "declined"]) {
    const row = await create({ subscriptionEmail: recipient });
    project.workbenchIssues = [{ title: "Search", status: "done", responseIds: [row._id] }];
    const hook = t.mock.method(Feedback, "updateOne", async function (...args) {
      await original.call(this, { _id: row._id }, { $set: { outcome: { state, decidedAt: new Date() } } });
      return original.apply(this, args);
    });
    await processShippedUpdates(project);
    hook.mock.restore();
    assert.equal(mail.length, 0);
    assert.equal(hook.mock.callCount(), 1);
    await processShippedUpdates(project);
  }
  assert.equal(mail.length, 0);
});

test("disabling project shipping disables manual replies for existing subscribers", async () => {
  const row = await create({ subscriptionEmail: recipient });
  await Project.updateOne({ _id: project._id }, { $set: { shippingUpdatesEnabled: false } });
  const result = await request("/" + row._id, fixed);
  assert.equal(result.item.canReply, false);
  assert.equal(result.notification, "skipped");
  assert.equal((await request("?state=fixed")).items[0].canReply, false);
  assert.equal(mail.length, 0);
});

test("a late send cannot mark a newer fixed decision as notified", async () => {
  const row = await create({ subscriptionEmail: recipient });
  send = async () => {
    await Feedback.updateOne({ _id: row._id }, { $set: { outcome: { state: "fixed", decidedAt: new Date(Date.now() + 1000), note: "New decision" } } });
    return { ok: true };
  };
  assert.equal((await request("/" + row._id, fixed)).notification, "sent");
  const latest = await Feedback.findById(row._id);
  assert.equal(latest.outcome.note, "New decision");
  assert.equal(latest.outcome.notifiedAt, null);
});

test("declines, plans, silent fixes and reopens stay out of shipping and PR counts", async () => {
  const { notificationState } = require("../services/pr-notifications");
  const rows = await Promise.all(Array.from({ length: 5 }, () => create({ subscriptionEmail: recipient })));
  project.workbenchIssues = [{ title: "Search", status: "done", responseIds: rows.map(row => row._id) }];
  await project.save();
  const run = { _id: id(), projectId: project._id, issueId: project.workbenchIssues[0]._id, status: "shipped" };
  const counts = () => notificationState(run, project, { Run: { updateOne: async () => {} } });
  for (const [i, row] of rows.entries()) await request("/" + row._id, { state: i % 2 ? "declined" : "planned" });
  assert.equal((await counts()).pending, 0);
  await processShippedUpdates(project);
  assert.equal((await request("/" + rows[0]._id, { state: "fixed", notify: false })).notification, "skipped");
  await request("", { feedbackIds: [rows[1]._id], state: "fixed" });
  await request("/" + rows[2]._id, { state: "open" });
  await request("", { feedbackIds: [rows[3]._id], state: "open" });
  await request("/" + rows[4]._id, { state: "fixed" });
  assert.equal((await counts()).total, 0);
  await processShippedUpdates(project);
  assert.equal(mail.length, 0);
  const untouched = await create({ subscriptionEmail: recipient });
  project.workbenchIssues[0].responseIds.push(untouched._id);
  assert.equal((await counts()).pending, 1);
  await processShippedUpdates(project);
  assert.equal(mail.length, 1);
  assert.equal((await counts()).sent, 1);
});

test("an answer saved from an old screen never overwrites what the reporter said since", async () => {
  const row = await create({});
  const { item } = await request("/" + row._id, { ...fixed, notify: false });
  const at = new Date();
  await Feedback.updateOne({ _id: row._id }, { $set: { verdict: { answer: "no", note: "Still broken", at }, outcomeNotify: false }, $unset: { outcome: 1 } });
  const { decidedAt } = item.outcome;
  await request("/" + row._id, { ...fixed, notify: true, decidedAt }, 409);
  const other = await create({});
  const bulk = await request("", { state: "fixed", feedbackIds: [row.id, other.id], seen: { [row.id]: decidedAt, [other.id]: null } });
  assert.deepEqual([bulk.updated, bulk.skipped], [1, [row.id]]);
  const saved = await Feedback.findById(row._id).lean();
  assert.equal(saved.outcome, undefined);
  assert.equal(saved.verdict.answer, "no");
  assert.equal(+(await Feedback.findById(other._id)).outcome.decidedAt, +new Date(bulk.decidedAt));
  assert.equal((await request("/" + row._id, { ...fixed, notify: false, decidedAt: null })).item.outcome.state, "fixed");
  for (const body of [{ state: "fixed", decidedAt: "soon" }, { state: "fixed", decidedAt: 1 }]) await request("/" + row._id, body, 400);
  for (const seen of [[], { bad: null }, { [row.id]: "soon" }]) await request("", { state: "fixed", feedbackIds: [row.id], seen }, 400);
  assert.equal(mail.length, 0);
});
test("a response linked to several shipped issues gets one email and is marked as told", async () => {
  const row = await create({ subscriptionEmail: recipient });
  project.workbenchIssues = ["Search", "Filters"].map(title => ({ title, status: "done", responseIds: [row._id] }));
  await project.save();
  await processShippedUpdates(project);
  await processShippedUpdates(project);
  assert.equal(mail.length, 1);
  assert.ok((await Feedback.findById(row._id)).outcome.notifiedAt);
  assert.equal((await request("/" + row._id, fixed)).notification, "skipped");
  assert.equal(mail.length, 1);
});
