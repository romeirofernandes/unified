const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const Project = require("../models/Project");
const User = require("../models/User");
const Delivery = require("../models/WebhookDelivery");
const { submitFeedback, resetFeedback, deleteAccount } = require("../services/project-lifecycle");
const { processWebhook, events } = require("../services/webhook-worker");
const { reportUrl } = require("../services/reporter-link");
const { decrypt } = require("../services/secret-storage");

process.env.INTEGRATION_ENCRYPTION_KEY = "e".repeat(64);
let mongo, server, base, user, editor, project, answers;
test.before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri());
  await Delivery.init();
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.user = { id: req.headers.editor ? editor : user._id }; next(); });
  for (const route of ["integrations", "outcomes", "reports"]) app.use("/" + route, require("../routes/" + route));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
});
test.after(async () => {
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
});
test.beforeEach(async () => {
  await Delivery.deleteMany({});
  editor = new mongoose.Types.ObjectId();
  user = await User.create({ firebaseUid: String(editor), email: editor + "@example.invalid" });
  project = await Project.create({ name: "Demo", userId: user._id, members: [{ userId: editor, role: "editor" }],
    fields: [{ type: "email", label: "Address" }, { type: "textarea", label: "Feedback" }] });
  answers = { [project.fields[0]._id]: "hidden@example.invalid", [project.fields[1]._id]: "Search private@example.com" };
});
async function call(path, method = "GET", body, member = false, status = 200) {
  const url = path.startsWith("/") ? path : "/integrations/" + project._id + (path && "/" + path);
  const response = await fetch(base + url, { method, headers: { "content-type": "application/json", ...(member && { editor: "yes" }) }, body: JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data));
  return data;
}
const settings = { enabled: true, url: "https://example.com/private-path", events };
function connect(t) {
  t.mock.method(require("node:dns/promises"), "lookup", async () => [{ address: "8.8.8.8", family: 4 }]);
  return call("webhook", "PUT", settings);
}
const submit = () => submitFeedback({ _id: project._id }, answers);

test("only owners can configure, test or rotate and secrets are shown once", async t => {
  for (const [path, method] of [["webhook", "PUT"], ["webhook/test", "POST"], ["webhook/secret", "POST"]]) {
    await call(path, method, settings, true, 404);
  }
  for (const url of ["http://example.com", "https://[::1]", "https://example.com:444"]) {
    await call("webhook", "PUT", { ...settings, url }, false, 400);
  }
  const saved = await connect(t);
  assert.ok(saved.webhookSecret);
  assert.equal(saved.webhook.host, "example.com");
  assert.equal((await call("", "GET", undefined, true)).webhook, undefined);
  const next = await call("webhook/secret", "POST");
  assert.notEqual(next.webhookSecret, saved.webhookSecret);
  const stored = await Project.findById(project._id).select("+webhookUrlEncrypted +webhookSecretEncrypted").lean();
  assert.equal(decrypt(stored.webhookSecretEncrypted), next.webhookSecret);
  assert.equal(decrypt(stored.webhookUrlEncrypted), settings.url);
  for (const body of [stored, await call(""), await call("webhook", "PUT", { enabled: true, events })]) {
    for (const value of ["private-path", saved.webhookSecret, next.webhookSecret]) assert.ok(!JSON.stringify(body).includes(value));
  }
  await call("webhook/test", "POST");
  await call("webhook/test", "POST", {}, false, 429);
  assert.equal(await Delivery.countDocuments(), 1);
  await call("webhook", "PUT", { disconnect: true });
  assert.equal(await Delivery.countDocuments(), 0);
  assert.equal(await Project.exists({ _id: project._id, $or: [{ webhookSecretEncrypted: { $exists: true } }, { webhookUrlEncrypted: { $exists: true } }] }), null);
});

test("submission, bulk answers, denial, a second fix and confirmation queue only redacted snapshots", async t => {
  await connect(t);
  const row = await submit();
  const path = "/outcomes/" + project._id;
  const verdict = "/reports/" + reportUrl(row._id).split("/").pop() + "/verdict";
  await call(path, "PATCH", { feedbackIds: [row._id], state: "fixed" });
  await call(verdict, "POST", { fixed: false });
  await call(path + "/" + row._id, "PATCH", { state: "fixed" });
  await call(verdict, "POST", { fixed: true });
  const rows = await Delivery.find().sort({ "event.createdAt": 1 }).lean();
  assert.deepEqual(rows.map(r => r.event.type), [events[0], events[1], events[2], events[1], events[3]]);
  assert.deepEqual(rows.map(r => r.event.feedback.outcome), [null, "fixed", null, "fixed", "fixed"]);
  for (const { event } of rows) {
    assert.equal(event.feedback.text, "Search [email]");
    assert.doesNotMatch(JSON.stringify(event), /@|context|screenshot|private-path/i);
  }
  await resetFeedback({ _id: project._id });
  assert.equal(await Delivery.countDocuments(), 0);
  await submit();
  await deleteAccount(user.firebaseUid, "fake", async () => {});
  assert.equal(await Delivery.countDocuments(), 0);
});

test("a failed outbox insert never loses the submission", async t => {
  await connect(t);
  t.mock.method(Delivery, "insertMany", async () => { throw new Error("failed"); });
  const row = await submit();
  assert.equal(await require("../models/Feedback").countDocuments({ projectId: project._id, _id: row._id }), 1);
});

test("two workers share one lease and stop after six attempts with the same event id", async t => {
  await connect(t);
  await submit();
  const ids = [];
  const send = async (url, key, event) => {
    ids.push(event.id);
    if (ids.length === 1) throw new Error("hidden@example.invalid " + url);
    return 503;
  };
  let now = new Date();
  for (let i = 0; i < 6; i++) {
    await Promise.all([processWebhook(now, send), processWebhook(now, send)]);
    assert.equal(ids.length, i + 1);
    assert.equal(await processWebhook(now, send), false);
    assert.equal((await call("")).webhook.error, i ? "HTTP 503" : "Could not reach the webhook.");
    now = new Date(+now + 60000 * 2 ** i);
  }
  assert.equal(await processWebhook(now, send), false);
  assert.equal(new Set(ids).size, 1);
  await submit();
  await processWebhook(now, async () => 204);
  assert.equal((await call("")).webhook.lastStatus, 204);
  assert.equal(await processWebhook(now, send), false);
});

test("Discord accepts owner connections only and forgets the URL on disconnect", async () => {
  const webhook = "https://discord.com/api/webhooks/123/private-token";
  const body = { webhook, enabled: true, cadence: "hourly" };
  await call("discord", "PUT", body, true, 404);
  await call("discord/test", "POST", {}, true, 404);
  const saved = await call("discord", "PUT", body);
  assert.equal(saved.discordConnected, true);
  assert.equal(saved.discord.cadence, "hourly");
  assert.doesNotMatch(JSON.stringify(saved), /private-token|Encrypted/);
  assert.equal(decrypt((await Project.findById(project._id).select("+discordWebhookEncrypted")).discordWebhookEncrypted), webhook);
  assert.equal((await call("discord", "PUT", { ...body, disconnect: true })).discordConnected, false);
  assert.equal(await Project.exists({ _id: project._id, discordWebhookEncrypted: { $exists: true } }), null);
});
