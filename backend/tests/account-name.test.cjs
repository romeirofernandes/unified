const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
let mongo, server, root;

before(async () => {
  const identity = (req, res, next) => { req.auth = { uid: "person" }; next(); };
  identity.forDeletion = identity;
  const path = require.resolve("../middleware/identity");
  require.cache[path] = { id: path, filename: path, loaded: true, exports: identity, children: [], paths: [] };
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const app = express();
  app.use(express.json());
  app.use("/auth", require("../routes/auth"));
  server = app.listen(0);
  root = `http://127.0.0.1:${server.address().port}/auth/user`;
});
after(async () => { server.close(); await mongoose.disconnect(); await mongo.stop(); });

const save = (body) => fetch(root, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
test("people can change the name teammates see, and nothing else", async () => {
  const User = require("../models/User");
  await User.create({ email: "person@example.com", firebaseUid: "person", displayName: "Old" });
  const response = await save({ displayName: "  New\u0000 name ", email: "other@example.com", deleting: true });
  assert.deepEqual([response.status, await response.json()], [200, { displayName: "New name" }]);
  const user = await User.findOne({ firebaseUid: "person" });
  assert.deepEqual([user.displayName, user.email, user.deleting], ["New name", "person@example.com", false]);
  for (const displayName of [undefined, 4, {}, "a".repeat(81)]) assert.equal((await save({ displayName })).status, 400);
  assert.equal((await (await save({ displayName: " " })).json()).displayName, null);
  await User.updateOne({ firebaseUid: "person" }, { deleting: true });
  assert.equal((await save({ displayName: "Later" })).status, 404);
});
