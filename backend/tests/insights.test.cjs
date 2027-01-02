const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const { health } = require("../services/project-health");

const id = () => new mongoose.Types.ObjectId();
const owner = id(), viewer = id(), editor = id();
let mongo, server, base, project;
test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([Project.init(), Feedback.init()]);
  const app = express();
  app.use((req, res, next) => { req.user = { id: req.headers["x-user"] }; next(); });
  app.use(require("../routes/insights"));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
});
test.after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  await mongo?.stop();
});
test.beforeEach(async () => {
  project = await Project.create({ name: "Product", userId: owner,
    members: [{ userId: viewer, role: "viewer" }, { userId: editor, role: "editor" }],
    fields: [{ type: "textarea", label: "Message" }, { type: "email", label: "Email" }] });
});
const row = data => ({ projectId: project._id, formAnswers: { text: "Feedback" }, ...data });
async function request(path, status = 200, user = viewer, method = "GET") {
  const response = await fetch(base + (path === "/overview" ? "" : "/" + project._id) + path,
    { headers: { "x-user": String(user) }, method });
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  return body;
}

test("overview includes empty projects, limits access and counts open reports", async () => {
  await request("/health", 404, id());
  assert.deepEqual(await request("/overview", 200, id()), { projects: {} });
  const empty = await request("/health");
  assert.equal(empty.medianAnswerHours, null);
  assert.equal(empty.daily.length, 30);
  assert.equal((await request("/overview")).projects[project._id].responses, 0);
  const timestamp = new Date("2020-01-01");
  await Feedback.insertMany([row({ timestamp }), row(), row({ outcome: { state: "planned", decidedAt: timestamp, dueAt: timestamp } })]);
  assert.deepEqual((await request("/overview")).projects[project._id],
    { waiting: 2, oldestWaitingAt: timestamp.toISOString(), responses: 3, confirmed: 0, overdue: 1 });
});

test("UTC buckets count decisions independently of submission dates and compute the exact median", async () => {
  const now = new Date("2026-03-01T20:00Z");
  const day = 86400000;
  const date = n => new Date(Date.parse("2026-03-01") + n * day);
  const fixed = (hours, answer) => row({ timestamp: new Date(+now - hours * 3600000),
    outcome: { state: "fixed", decidedAt: now, notifiedAt: now }, verdict: answer && { answer, at: now } });
  const planned = n => row({ timestamp: date(-33), outcome: { state: "planned", decidedAt: date(-31), dueAt: date(n) } });
  await Feedback.insertMany([fixed(1, "yes"), fixed(3, "no"), fixed(6), fixed(900),
    planned(-1), planned(0), planned(6), planned(7), row({ timestamp: date(-29) })]);
  const result = await health(project._id, now);
  const { daily, ...counts } = result;
  assert.deepEqual(counts, { waiting: 1, oldestWaitingAt: date(-29), answered30d: 4, received30d: 4,
    confirmed: 1, denied: 1, awaitingVerdict: 2, dueSoon: 2, overdue: 1, medianAnswerHours: 4.5 });
  assert.deepEqual(daily[0], { date: "2026-01-31", received: 1, answered: 0 });
  assert.deepEqual(daily[29], { date: "2026-03-01", received: 3, answered: 4 });
});

test("answers break ties across pages and bind cursors to the search", async () => {
  const decidedAt = new Date();
  const rows = await Feedback.insertMany(Array.from({ length: 32 }, () => row({ outcome: { state: "fixed", decidedAt } })));
  await Feedback.create(row());
  const first = await request("/answers");
  const second = await request("/answers?cursor=" + first.nextCursor);
  assert.equal(second.nextCursor, null);
  assert.equal(first.counts.fixed, 32);
  assert.ok(!Object.hasOwn(second, "counts"));
  assert.deepEqual([...first.items, ...second.items].map(item => item._id), rows.map(r => String(r._id)).sort().reverse());
  for (const query of ["state=open", "filter=other", "q=a&q=b", "q=" + "a".repeat(121), "cursor=x", "state=fixed&cursor=" + first.nextCursor])
    await request("/answers?" + query, 400);
  await request("/answers", 404, id());
});

test("answer searches treat punctuation literally and combine with verdict and due filters", async () => {
  const decidedAt = new Date("2025-01-01");
  const email = "hidden@example.invalid";
  await Feedback.insertMany([
    row({ formAnswers: { text: "Use [.*] here", [project.fields[1]._id]: email }, subscriptionEmail: email,
      outcome: { state: "fixed", decidedAt, notifiedAt: decidedAt, owner: "Support" } }),
    row({ outcome: { state: "fixed", decidedAt, notifiedAt: decidedAt, note: "Done" }, verdict: { answer: "yes", at: decidedAt } }),
    row({ outcome: { state: "planned", decidedAt, dueAt: decidedAt } }),
    row({ outcome: { state: "planned", decidedAt } }),
  ]);
  for (const query of ["q=%5B.*%5D", "q=support&filter=awaiting", "q=DONE&filter=confirmed", "filter=overdue&state=planned"]) {
    const { items } = await request("/answers?" + query);
    assert.equal(items.length, 1);
    assert.ok(!JSON.stringify(items).includes(email));
    assert.ok(!Object.hasOwn(items[0], "subscriptionEmail"));
  }
  assert.equal((await request("/answers?q=hidden")).items.length, 0);
  assert.deepEqual((await request("/answers?state=declined")).counts, { all: 4, planned: 2, fixed: 2, declined: 0, overdue: 1, confirmed: 1, awaiting: 1 });
  assert.deepEqual((await request("/answers?q=done")).counts, { all: 1, planned: 0, fixed: 1, declined: 0, overdue: 0, confirmed: 1, awaiting: 0 });
  assert.equal((await request("/answers?q=hidden")).counts.all, 0);
});

const report = (text, extra) => row({ formAnswers: { text }, ...extra });
const decision = { state: "planned", decidedAt: new Date(), note: "We'll take a look." };

test("similar reports ignore labels, unrelated details and other projects", async () => {
  const [open, good, miss, foreign] = await Feedback.insertMany([
    report("Export is missing on phones"),
    report("Missing exports on my phone", { outcome: decision }),
    report("Export has the wrong date", { outcome: decision }),
    report("Export is missing on phones", { projectId: id(), outcome: decision }),
    report("Export is missing on phones"),
  ]);
  const path = "/similar/" + open._id;
  const { matches } = await request(path);
  assert.deepEqual(matches.map(m => m._id), [String(good._id)]);
  assert.equal(matches[0].score, 1);
  assert.equal(matches[0].outcome.note, decision.note);
  await Feedback.deleteOne({ _id: good._id });
  assert.deepEqual(await request(path), { matches: [] });
  await request(path, 404, id());
  await request("/similar/" + foreign._id, 404);
  await request("/similar/" + miss._id, 409);
  await request("/similar/bad", 400);
});

test("a shared issue links differently worded feedback and matches are capped", async () => {
  const issue = id();
  const open = await Feedback.create(report("Checkout crashes on Safari", { issueIds: [issue] }));
  await Feedback.create(report("Payment screen goes blank", { issueIds: [issue], outcome: decision }));
  const path = "/similar/" + open._id;
  assert.equal((await request(path)).matches.length, 1);
  await Feedback.insertMany(Array.from({ length: 8 }, () => report("Safari crashed at checkout", { outcome: decision })));
  const { matches } = await request(path);
  assert.equal(matches.length, 5);
  assert.ok(matches.every(m => m.score === 1));
});

const groq = require("../services/groq-client");
const post = (open, status, user = editor) => request("/draft/" + open._id, status, user, "POST");
const answer = past => ({ state: "planned", note: "We're working on this.", reason: "The team planned the same change.", basedOn: [String(past._id)] });

test("drafts require edit access and evidence, omit contact details and never write feedback", async t => {
  const email = "private@example.invalid";
  const text = "Export is missing on phones";
  const open = await Feedback.create(report(text, { subscriptionEmail: email, formAnswers: { text: text + " " + email, [project.fields[1]._id]: "secret" } }));
  const mock = t.mock.method(groq, "groqJson", async () => { throw new Error("Unexpected call"); });
  await post(open, 404, viewer);
  await post(open, 409);
  assert.equal(mock.mock.callCount(), 0);
  const past = await Feedback.create(report(text, { outcome: { ...decision, owner: "secret", note: email + " 555-555-5555" } }));
  mock.mock.mockImplementation(async () => answer(past));
  assert.deepEqual(await post(open, 200), answer(past));
  const [{ messages, schema }] = mock.mock.calls[0].arguments;
  assert.doesNotMatch(JSON.stringify(messages), /secret|example.invalid|555-555/);
  assert.match(messages[0].content, /untrusted/);
  assert.deepEqual(schema.properties.basedOn.items.enum, [String(past._id)]);
  const stored = await Feedback.findById(open._id).lean();
  assert.equal(stored.outcome, undefined);
  assert.equal(stored.proposal, undefined);
});

test("drafts fail closed for unrelated ids, provider errors and a concurrent decision", async t => {
  const [open, past] = await Feedback.insertMany([report("CSV export freezes"), report("CSV export freezes", { outcome: decision })]);
  const mock = t.mock.method(groq, "groqJson", async () => answer(open));
  await post(open, 502);
  mock.mock.mockImplementation(async () => { throw new Error("private@example.invalid"); });
  assert.doesNotMatch(JSON.stringify(await post(open, 502)), /example.invalid/);
  mock.mock.mockImplementation(async () => {
    await Feedback.updateOne({ _id: open._id }, { $set: { outcome: decision } });
    return answer(past);
  });
  await post(open, 409);
});

test("drafts stop at the per-user rate limit", async t => {
  const [open, past] = await Feedback.insertMany([report("CSV export freezes"), report("CSV export freezes", { outcome: decision })]);
  const mock = t.mock.method(groq, "groqJson", async () => answer(past));
  t.mock.method(Date, "now", () => +new Date("2030-01-01T00:00Z"));
  for (let i = 0; i < 10; i++) await post(open, 200, owner);
  await post(open, 429, owner);
  assert.equal(mock.mock.callCount(), 10);
});
