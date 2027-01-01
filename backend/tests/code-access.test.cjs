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
