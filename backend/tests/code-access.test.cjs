const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Project = require("../models/Project");
const User = require("../models/User");
const ApiToken = require("../models/ApiToken");
const Feedback = require("../models/Feedback");
const id = () => new mongoose.Types.ObjectId();
const editor = id(), viewer = id();
let mongo, server, base, project, path;

test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await ApiToken.init();
  const app = express();
  app.use(express.json());
  app.use("/tokens", (req, res, next) => { req.user = { id: req.get("user") }; next(); }, require("../routes/tokens"));
  app.use("/v1", require("../routes/api-v1"));
  app.use("/mcp", require("../routes/mcp"));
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
  const owner = await User.create({ firebaseUid: String(id()), email: id() + "@example.invalid" });
  project = await Project.create({ name: "Test", userId: owner._id,
    fields: [{ type: "email", label: "Email" }, { type: "text", label: "Comment" }],
    members: [{ userId: editor, role: "editor" }, { userId: viewer, role: "viewer" }] });
  path = "/tokens/" + project.id;
});

function request(url, body, secret, headers, method = body ? "POST" : "GET") {
  return fetch(base + url, { method, body: body ? JSON.stringify(body) : undefined, headers: {
    user: project.userId, "Content-Type": "application/json", Authorization: "Bearer " + secret, ...headers,
  } });
}
const create = (scope = "read", user = project.userId) => request(path, { name: "Local", scope }, null, { user });

test("only editors and owners manage tokens, and secrets appear once", async () => {
  assert.equal((await create("read", viewer)).status, 404);
  assert.equal((await create("admin")).status, 400);
  const res = await create("write", editor);
  assert.equal(res.status, 201);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const { token, secret } = await res.json();
  assert.match(secret, /^ua_[a-f0-9]{64}$/);
  assert.deepEqual(Object.keys(token).sort(), ["_id", "createdAt", "lastUsedAt", "name", "scope"]);
  assert.deepEqual(await (await request(path)).json(), { tokens: [token] });
  assert.ok(!JSON.stringify(await ApiToken.collection.findOne({ projectId: project._id })).includes(secret));
  assert.equal((await request(path + "/" + token._id, null, null, { user: viewer }, "DELETE")).status, 404);
  assert.equal((await request(path + "/" + token._id, null, null, {}, "DELETE")).status, 204);
});

test("parallel creates respect the project limit", async () => {
  const results = await Promise.all(Array.from({ length: 12 }, () => create()));
  assert.equal(results.filter(r => r.status === 201).length, 10);
  assert.equal(results.filter(r => r.status === 409).length, 2);
});

const reports = "/v1/reports";
const read = (secret, suffix = "") => request(reports + suffix, null, secret);
test("both scopes require a live creator with edit access and a live project", async () => {
  assert.equal((await read("bad")).status, 401);
  const { secret, token } = await (await create()).json();
  assert.equal((await read(secret)).status, 200);
  const used = (await ApiToken.findById(token._id)).lastUsedAt;
  assert.ok(used);
  await read(secret);
  assert.deepEqual((await ApiToken.findById(token._id)).lastUsedAt, used);
  await request(path + "/" + token._id, null, null, {}, "DELETE");
  assert.equal((await read(secret)).status, 401);
  await User.create({ _id: editor, firebaseUid: String(editor), email: "editor@example.invalid" });
  const write = await (await create("write", editor)).json();
  assert.equal((await read(write.secret)).status, 200);
  await Project.updateOne({ _id: project._id }, { $set: { "members.0.role": "viewer" } });
  assert.equal((await read(write.secret)).status, 401);
  const other = await (await create()).json();
  await User.deleteOne({ _id: project.userId });
  assert.equal((await read(other.secret)).status, 401);
  await Project.updateOne({ _id: project._id }, { $set: { "members.0.role": "editor" } });
  await Project.deleteOne({ _id: project._id });
  assert.equal((await read(write.secret)).status, 401);
});

test("pages break ties, filter states and only search redacted answers", async () => {
  const { secret } = await (await create()).json();
  const timestamp = new Date();
  const rows = await Feedback.insertMany(Array.from({ length: 32 }, (_, i) => ({
    projectId: project._id, timestamp, subscriptionEmail: "private@example.invalid",
    formAnswers: { [project.fields[0].id]: "hidden", text: "Hello private@example.invalid" },
    ...(i === 0 && { outcome: { state: "fixed", decidedAt: timestamp } }),
  })));
  const first = await (await read(secret, "?q=HELLO")).json();
  assert.equal(first.items.length, 30);
  assert.doesNotMatch(JSON.stringify(first), /hidden|private|subscriptionEmail/);
  const next = await (await read(secret, "?cursor=" + first.nextCursor)).json();
  assert.equal(next.items.length, 1);
  assert.equal(new Set([...first.items, ...next.items].map(x => x._id)).size, 31);
  assert.equal((await (await read(secret, "?state=fixed")).json()).items[0]._id, rows[0].id);
  for (const q of ["hidden", "private"]) assert.deepEqual((await (await read(secret, "?q=" + q)).json()).items, []);
  assert.equal((await read(secret, "?cursor=bad")).status, 400);
  assert.equal((await read(secret, "?state=bad")).status, 400);
});

test("proposals replace drafts only within the project and leave answers untouched", async () => {
  const { secret } = await (await create("write")).json();
  const row = await Feedback.create({ projectId: project._id, formAnswers: { text: "Help" } });
  const foreign = await Feedback.create({ projectId: id(), formAnswers: { text: "Other" } });
  const body = { state: "fixed", note: "Try again" };
  const post = (data, auth = secret, key = row.id) => request(reports + "/" + key + "/proposals", data, auth);
  assert.equal((await read(secret, "/" + foreign.id)).status, 404);
  assert.equal((await post(body, secret, foreign.id)).status, 404);
  assert.equal((await post(body, (await (await create()).json()).secret)).status, 403);
  for (const data of [{ ...body, state: "open" }, { ...body, note: " " }, { ...body, notify: true }]) {
    assert.equal((await post(data)).status, 400);
  }
  assert.equal((await (await post(body)).json()).proposal.by, "Local");
  assert.equal((await (await post({ ...body, state: "planned" })).json()).proposal.state, "planned");
  assert.equal((await Feedback.findById(row.id)).outcome, undefined);
  assert.equal((await request(path + "/proposals/" + row.id, null, null, {}, "DELETE")).status, 204);
  await Feedback.updateOne({ _id: row.id }, { $set: { outcome: { state: "declined", decidedAt: new Date() } } });
  assert.equal((await post(body)).status, 409);
  assert.equal((await Feedback.findById(row.id)).proposal, undefined);
});
