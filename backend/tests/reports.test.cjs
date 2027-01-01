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
  project = await Project.create({ userId, name: "Example", members: [{ userId: member, role: "viewer" }],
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
