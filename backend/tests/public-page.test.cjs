const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const Project = require("../models/Project");
const User = require("../models/User");
const Feedback = require("../models/Feedback");
const { Page, Item, Entry, Vote } = require("../models/PublicPage");
const { resetFeedback, deleteProject, deleteAccount } = require("../services/project-lifecycle");

let mongo, server, base, project, users, manage;
test.before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri());
  await Promise.all([Page, Item, Entry, Vote].map(model => model.init()));
  const app = express();
  app.use(require("cors")(require("../config/cors")));
  app.use(express.json());
  app.use((req, res, next) => { req.user = users[req.headers.role]; next(); });
  app.use("/manage", require("../routes/public-page"));
  app.use("/workbench", require("../routes/workbench"));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
});
test.after(async () => { server?.close(); await mongoose.disconnect(); await mongo?.stop(); });
test.beforeEach(async () => {
  users = {};
  for (const role of ["owner", "editor", "viewer", "other"]) {
    const uid = new mongoose.Types.ObjectId().toString();
    users[role] = await User.create({ firebaseUid: uid, email: uid + "@example.com" });
  }
  project = await Project.create({ name: "Test product", userId: users.owner.id,
    members: ["editor", "viewer"].map(role => ({ role, userId: users[role].id })),
    fields: [{ type: "textarea", label: "Message" }, { type: "email", label: "Email" }, { type: "text", label: "Your name" }],
    workbenchIssues: ["done", "todo", "in_progress"].map(status => ({ title: "Fix search", description: "internal description", status })) });
  manage = "/manage/" + project.id;
});
async function call(role, method, path, status, body, headers) {
  const response = await fetch(base + path, { method, headers: { ...(role && { role }), "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  assert.equal(response.status, status, method + " " + path + " returned " + response.status);
  return response.json();
}
const save = (body, status = 200) => call("owner", "PUT", manage + "/settings", status, body);
const add = (path, body) => call("editor", "POST", manage + "/" + path, 201, body);
const read = () => call("viewer", "GET", manage, 200);

test("viewers read, editors manage content, only owners change settings", async () => {
  const initial = await read();
  assert.equal(initial.settings.enabled, false);
  assert.match(initial.settings.slug, /^test-product-[a-f0-9]{6}$/);
  await call("other", "GET", manage, 404);
  for (const role of ["other", "viewer", "editor"]) await call(role, "PUT", manage + "/settings", 404, { enabled: true });
  for (const path of ["entries", "items"]) {
    const url = manage + "/" + path;
    await call("viewer", "POST", url, 404, { title: "Test" });
    const row = await add(path, { title: "Test" });
    const detail = url + "/" + row._id;
    await call("viewer", "PATCH", detail, 404, { title: "Changed" });
    await call("viewer", "DELETE", detail, 404);
    await call("owner", "PATCH", detail, 200, { title: "Changed" });
    await call("editor", "DELETE", detail, 200);
    await call("editor", "PATCH", detail, 404, { title: "Changed" });
    await call("editor", "POST", url, 400, { title: "Test", issueId: users.owner.id });
    await call("editor", "POST", url, 400, { title: "Test", votes: 10 });
  }
  await call("editor", "POST", manage + "/entries", 400, { title: "Test", quotes: [1] });
});

test("slug validation, concurrent claims and reuse after rename", async () => {
  for (const slug of ["ab", "x".repeat(49), "api", "admin", "A-b", "a/b", "a b", 42]) await save({ slug }, 400);
  const other = await Project.create({ userId: users.owner.id, name: "Other", fields: project.fields });
  const paths = [manage, "/manage/" + other.id];
  const responses = await Promise.all(paths.map(path => fetch(base + path + "/settings", {
    method: "PUT", headers: { role: "owner", "content-type": "application/json" }, body: JSON.stringify({ slug: "same-address" }),
  })));
  const statuses = responses.map(r => r.status);
  assert.deepEqual([...statuses].sort(), [200, 409]);
  await call("owner", "PUT", paths[statuses.indexOf(200)] + "/settings", 200, { slug: "new-address" });
  await call("owner", "PUT", paths[statuses.indexOf(409)] + "/settings", 200, { slug: "same-address" });
});
