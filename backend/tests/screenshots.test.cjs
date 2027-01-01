const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash, randomBytes } = require("node:crypto");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const User = require("../models/User");
const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const Screenshot = require("../models/Screenshot");
const { submitFeedback, resetFeedback, deleteProject } = require("../services/project-lifecycle");

process.env.INTEGRATION_ENCRYPTION_KEY = randomBytes(32).toString("hex");
const owner = new mongoose.Types.ObjectId();
const viewer = new mongoose.Types.ObjectId();
const key = "uf_" + randomBytes(32).toString("hex");
const bytes = Buffer.alloc(1024 * 1024);
bytes.write("89504e470d0a1a0a", "hex");
const screenshot = "data:image/png;base64," + bytes.toString("base64");
const context = { browser: "Browser", errors: [{ message: "Error", at: "2026-01-01" }] };
const form = { name: "Feedback", fields: [{ type: "text", label: "Message" }] };
let mongo, server, base;

test.before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri());
  await Screenshot.init();
  await User.create({ _id: owner, firebaseUid: String(owner), email: "owner@example.com" });

  // Exercise the actual parser order without loading credentials, workers or external services.
  const app = express();
  const listen = app.listen.bind(app);
  app.listen = () => { server = listen(0, "127.0.0.1"); };
  const stub = (req, res, next) => next();
  const modules = {
    express: Object.assign(() => app, express),
    cors: () => stub, dotenv: { config() {} },
    "./config/db": () => new Promise(() => {}),
    "./routes/github-webhook": { createWebhook: () => stub },
    "./middleware/auth": (req, res, next) => { req.user = { id: req.get("user") }; next(); },
  };
  for (const name of ["projects", "widget", "submissions", "context", "feedback"]) modules["./routes/" + name] = require("../routes/" + name);
  require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("../server"), "utf8"), {
    process: { env: {} }, require: name => modules[name] || stub, console: { log() {} },
  });
  await require("node:events").once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}/api`;
});

test.after(async () => {
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
});

function request(path, body, user = owner, method = body ? "POST" : "GET") {
  return fetch(base + path, {
    method, headers: { user: String(user), authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function fixture(capture) {
  const response = await request("/projects", { ...form, capture });
  assert.equal(response.status, 201);
  const project = await response.json();
  const id = project._id;
  const formAnswers = { [project.fields[0]._id]: "Keep these words" };
  await Project.updateOne({ _id: id }, {
    submissionKeyHash: createHash("sha256").update(key).digest("hex"), members: [{ userId: viewer, role: "viewer" }],
  });
  return { id, project, formAnswers };
}

test("capture defaults off and partial changes preserve the other flag", async () => {
  const { id, project, formAnswers } = await fixture();
  const settings = async () => (await (await request("/widget/" + id)).json()).capture;
  assert.deepEqual(await settings(), { pins: false, details: false, screenshot: false });
  const response = await request("/widget/" + id, { formAnswers, context, screenshot });
  assert.equal(response.status, 201);
  const row = await Feedback.findById((await response.json()).id).lean();
  assert.equal(row.context, undefined);
  assert.equal(row.hasScreenshot, false);
  assert.equal(await Screenshot.countDocuments({ projectId: id }), 0);
  for (const capture of [{ details: true }, { screenshot: true }]) {
    assert.equal((await request("/projects/" + id, { ...form, fields: project.fields, capture }, owner, "PUT")).status, 200);
  }
  assert.deepEqual(await settings(), { pins: false, details: true, screenshot: true });
});

test("both APIs accept large images, restrict reads to the project and enforce expiry", async () => {
  const { id, formAnswers } = await fixture({ details: true, screenshot: true });
  const other = await fixture();
  for (const route of ["widget", "submissions"]) {
    const response = await request("/" + route + "/" + id, { formAnswers, screenshot, context });
    assert.equal(response.status, 201);
    const { id: feedbackId } = await response.json();
    const row = await Feedback.findById(feedbackId).lean();
    assert.equal(row.context.errors[0].message, "Error");
    assert.equal(row.hasScreenshot, true);
    const image = await Screenshot.findById(feedbackId).select("+encrypted");
    assert.ok(!image.encrypted.includes(bytes.toString("base64").slice(0, 80)));
    assert.ok(Math.abs(image.expiresAt - Date.now() - 90 * 86400000) < 60000);
    const path = `/context/${id}/${feedbackId}/screenshot`;
    assert.equal((await request(path, undefined, new mongoose.Types.ObjectId())).status, 404);
    assert.equal((await request(path.replace(id, other.id))).status, 404);
    const result = await request(path, undefined, viewer);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("content-type"), "image/png");
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.equal(result.headers.get("x-content-type-options"), "nosniff");
    assert.match(result.headers.get("content-security-policy"), /default-src 'none'/);
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes);
    await Screenshot.updateOne({ _id: feedbackId }, { expiresAt: new Date(0) });
    assert.equal((await request(path)).status, 404);
  }
  assert.ok((await Screenshot.listIndexes()).some(index => index.key.expiresAt && index.expireAfterSeconds === 0));
});

test("bad images preserve answers and oversized requests receive a clear 413", async () => {
  const { id, formAnswers } = await fixture({ screenshot: true });
  const path = "/widget/" + id;
  const response = await request(path, { formAnswers, context, screenshot: screenshot.replace("png", "jpeg") });
  assert.equal(response.status, 201);
  const row = await Feedback.findById((await response.json()).id).lean();
  assert.deepEqual(row.formAnswers, formAnswers);
  assert.equal(row.hasScreenshot, false);
  assert.equal(row.context, undefined);
  const large = await request(path, { screenshot: "a".repeat(1600000) });
  assert.equal(large.status, 413);
  assert.match((await large.json()).message, /too large/);
});

test("a failed image write rolls back feedback", async t => {
  const { id, formAnswers } = await fixture({ screenshot: true });
  t.mock.method(Screenshot, "create", async () => { throw new Error("write failed"); });
  await assert.rejects(submitFeedback({ _id: id }, formAnswers, undefined, { screenshot }), /write failed/);
  assert.equal(await Feedback.countDocuments({ projectId: id }), 0);
});

test("reset and deletion racing submissions never orphan images", async () => {
  const { id, formAnswers } = await fixture({ screenshot: true });
  const filter = { _id: id };
  const submit = () => submitFeedback(filter, formAnswers, undefined, { screenshot });
  await submit();
  await Promise.all([resetFeedback(filter), submit()]);
  const rows = await Feedback.distinct("_id", { projectId: id });
  assert.deepEqual(await Screenshot.distinct("_id", { projectId: id }), rows);
  await submit();
  await Promise.all([deleteProject(filter), submit().catch(error => assert.equal(error.status, 404))]);
  assert.equal(await Screenshot.countDocuments({ projectId: id }), 0);
});

test("a picture that can't be stored never costs the feedback", async t => {
  const { id, formAnswers } = await fixture({ details: true, screenshot: true });
  t.mock.method(require("node:crypto"), "randomBytes", () => { throw new Error("No key"); });
  t.mock.method(console, "error", () => {});
  const storage = require.resolve("../services/secret-storage"), lifecycle = require.resolve("../services/project-lifecycle");
  const saved = [require.cache[storage], require.cache[lifecycle]];
  delete require.cache[storage]; delete require.cache[lifecycle];
  t.after(() => { [require.cache[storage], require.cache[lifecycle]] = saved; });
  const feedback = await require("../services/project-lifecycle").submitFeedback({ _id: id }, formAnswers, undefined, { context, screenshot });
  const row = await Feedback.findById(feedback._id).lean();
  assert.equal(row.hasScreenshot, false);
  assert.equal(row.context.errors[0].message, "Error");
  assert.equal(await Screenshot.countDocuments({ _id: feedback._id }), 0);
});

test("both submission routes keep valid pins only when enabled", async () => {
  const pin = { note: "Try this", selector: "#pay", element: "button", page: "https://example.com/pay?q=test",
    rect: { x: -1, y: 2, width: 100, height: 45 }, viewport: { width: 400, height: 800 } };
  for (const pins of [false, true]) {
    const { id, formAnswers } = await fixture({ pins });
    const list = "/feedback/project/" + id;
    assert.equal((await request(list, undefined, new mongoose.Types.ObjectId())).status, 404);
    assert.equal((await (await request("/widget/" + id)).json()).capture.pins, pins);
    for (const route of ["widget", "submissions"]) {
      const response = await request("/" + route + "/" + id, { formAnswers, pins: [null, {}, pin] });
      assert.equal(response.status, 201);
      const row = await Feedback.findById((await response.json()).id).lean();
      assert.deepEqual(row.formAnswers, formAnswers);
      assert.equal(row.pins.length, Number(pins));
      const items = await (await request(list, undefined, viewer)).json();
      assert.deepEqual(items.find(item => item._id === String(row._id)).pins, JSON.parse(JSON.stringify(row.pins)));
      if (pins) {
        assert.ok(row.pins[0]._id);
        assert.equal(row.pins[0].page, "https://example.com/pay");
      }
    }
  }
});
