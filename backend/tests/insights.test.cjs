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
