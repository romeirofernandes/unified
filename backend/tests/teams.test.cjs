const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const User = require("../models/User");
const Project = require("../models/Project");
const Invite = require("../models/Invite");
const Connection = require("../models/PullRequestConnection");
const Run = require("../models/PullRequestRun");
const mail = require("../services/email-transport");
const { deleteAccount, deleteProject } = require("../services/project-lifecycle");

let mongo, server, base, users, project;
const form = { name: "Product", fields: [{ type: "text", label: "Message" }] };
const issue = { title: "Improve search", description: "Find results faster", status: "todo" };
test.before(async () => {
  process.env.INTEGRATION_ENCRYPTION_KEY = "ab".repeat(32);
  process.env.FRONTEND_URL = "https://example.invalid";
  process.env.EMAIL_TRANSPORT = "disabled";
  delete process.env.SLACK_CLIENT_ID;
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri());
  await Invite.init();
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = users[req.headers.role];
    req.auth = { email: req.headers.email || req.user.email, email_verified: !req.headers.unverified };
    next();
  });
  for (const name of ["projects", "members", "invites", "feedback", "outcomes", "workbench", "integrations"]) app.use("/" + name, require("../routes/" + name));
  app.use("/pr", require("../routes/pull-requests").createRouter({
    github: { configured: () => true, authorization: () => ({ state: "test", url: "https://example.invalid" }),
      stateHash: () => "test", repositoryClient: async () => ({ repo: {} }) },
    workflow: { syncRun: async () => {}, recoverRun: async () => {}, markShipped: async () => {} },
  }));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
});
test.after(async () => { server?.close(); await mongoose.disconnect(); await mongo?.stop(); });
test.beforeEach(async () => {
  users = {};
  for (const role of ["owner", "editor", "viewer", "stranger", "other"]) {
    const uid = new mongoose.Types.ObjectId().toString();
    users[role] = await User.create({ firebaseUid: uid, displayName: role, email: uid + "@example.com" });
  }
  project = await Project.create({ ...form, userId: users.owner.id, members: ["viewer", "editor"].map(role => ({ userId: users[role].id, role })),
    workbenchIssues: [{ ...issue, title: "First" }, issue], notifications: { email: { lockToken: "private" } } });
});
async function call(role, method, path, status, body, headers) {
  const response = await fetch(base + path, { method, headers: { role, "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  assert.equal(response.status, status, role + " " + method + " " + path + " returned " + response.status);
  if (response.headers.get("content-type")?.includes("event-stream")) return response.body.cancel();
  return response.json();
}
const send = (role = "viewer", email = users.stranger.email) =>
  call("owner", "POST", "/members/" + project.id + "/invites", 201, { email, role });
const link = result => "/invites/" + result.url.split("/").pop();

test("replacement invalidates the old link and only one verified recipient can accept", async () => {
  const first = await send();
  const next = await send("editor", users.stranger.email.toUpperCase());
  assert.equal(next.emailed, false);
  assert.match(next.url, /^https:\/\/example\.invalid\/invite\/[a-f0-9]{64}$/);
  assert.equal(await Invite.countDocuments({ projectId: project.id }), 1);
  const stored = await Invite.collection.findOne({ projectId: project._id });
  assert.equal(stored.expiresAt - stored.createdAt, 7 * 86400000);
  assert.ok(!JSON.stringify(stored).includes(next.url.split("/").pop()));
  assert.deepEqual(Object.keys(next.invite).sort(), ["_id", "createdAt", "email", "expiresAt", "role"]);
  await call("stranger", "GET", link(first), 404);
  const path = link(next);
  assert.equal((await call("other", "GET", path, 200)).emailMatches, false);
  assert.equal((await call("stranger", "GET", path, 200)).emailMatches, true);
  await call("stranger", "POST", path + "/accept", 403, {}, { unverified: "1" });
  await call("stranger", "POST", path + "/accept", 403, {}, { email: users.other.email });
  const attempts = await Promise.all([1, 2].map(() => fetch(base + path + "/accept", { method: "POST", headers: { role: "stranger", email: users.stranger.email.toUpperCase() } })));
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 404]);
  const detail = await call("stranger", "GET", "/projects/" + project.id, 200);
  assert.equal(detail.role, "editor");
  assert.equal(detail.memberCount, 4);
  const member = "/members/" + project.id + "/" + users.stranger.id;
  await call("owner", "PATCH", member, 200, { role: "viewer" });
  await call("stranger", "PUT", "/projects/" + project.id, 404, form);
  await call("stranger", "DELETE", member, 200);
  await call("stranger", "GET", "/projects/" + project.id, 404);
});

test("invalid, expired, revoked and excessive invites fail safely, email failure leaves a usable link", async t => {
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  const path = "/members/" + project.id;
  await call("owner", "PATCH", path + "/" + users.owner.id, 404, { role: "viewer" });
  await call("owner", "DELETE", path + "/" + users.owner.id, 404);
  await call("owner", "POST", path + "/invites", 400, { email: "bad", role: "editor" });
  await call("owner", "POST", path + "/invites", 400, { email: users.other.email, role: "owner" });
  t.mock.method(mail, "emailReady", () => true);
  const delivery = t.mock.method(mail, "sendEmail", async () => { throw new Error("Unavailable"); });
  const failed = await send();
  assert.equal(failed.emailed, false);
  await call("stranger", "GET", link(failed), 200);
  await Invite.updateOne({ _id: failed.invite._id }, { expiresAt: new Date(0) });
  await call("stranger", "POST", link(failed) + "/accept", 404);
  delivery.mock.mockImplementation(async () => {});
  const sent = await send();
  assert.equal(sent.emailed, true);
  assert.ok(delivery.mock.calls.at(-1).arguments[0].text.includes(sent.url));
  await call("owner", "DELETE", path + "/invites/" + sent.invite._id, 200);
  await call("stranger", "GET", link(sent), 404);
  for (let i = 0; i < 6; i++) await send();
  await call("owner", "POST", path + "/invites", 429, { email: users.other.email, role: "viewer" });
});

test("account and project deletion clean up memberships and invites", async () => {
  await send();
  await deleteAccount(users.viewer.firebaseUid, "", async () => {});
  assert.equal(await Project.countDocuments({ "members.userId": users.viewer.id }), 0);
  await deleteProject({ _id: project._id });
  assert.equal(await Invite.countDocuments({ projectId: project.id }), 0);
});

for (const role of ["owner", "editor", "viewer", "stranger"]) {
  test("project route permissions for " + role, async () => {
    const permitted = { own: role === "owner", edit: ["editor", "owner"].includes(role), view: role !== "stranger" };
    const check = (need, method, path, body, status = 200) => call(role, method, path, permitted[need] ? status : 404, body);
    const id = project.id, owner = users.owner.id;
    const detail = "/projects/" + id, members = "/members/" + id, feedback = "/feedback/project/" + id;
    const integrations = "/integrations/" + id, board = "/workbench/" + id, pr = "/pr/" + id;
    const card = project.workbenchIssues[1], ticket = board + "/" + card.id;
    const response = await require("../models/Feedback").create({ projectId: id, formAnswers: {}, subscriptionEmail: "private@example.invalid" });
    await Project.updateOne({ _id: id }, { $set: { feedbackSummary: { schemaVersion: 2, responseIds: [response.id], evidence: [] } } });
    const created = await call(role, "POST", "/projects", 201, form);
    assert.equal(created.role, "owner");
    assert.equal(created.memberCount, 1);
    assert.ok(!("members" in created));
    const list = await call(role, "GET", "/projects", 200);
    const listed = list.find(item => item._id === id);
    assert.equal(Boolean(listed), permitted.view);
    const read = await check("view", "GET", detail);
    const saved = await check("edit", "PUT", detail, { ...form, fields: project.fields, shippingUpdatesEnabled: false });
    for (const value of [listed, read, saved].filter(value => value?._id)) {
      assert.equal(value.role, role);
      assert.equal(value.memberCount, 3);
      assert.ok(!("members" in value));
      assert.ok(!JSON.stringify(value).includes("private"));
    }
    await check("own", "PUT", detail, { ...form, fields: project.fields, shippingUpdatesEnabled: true });
    for (const method of ["POST", "GET", "DELETE"]) await check("own", method, detail + "/submission-key");
    const rows = await check("view", "GET", feedback);
    assert.ok(!JSON.stringify(rows).includes("subscriptionEmail"));
    await check("edit", "POST", feedback + "/summary");
    await check("edit", "POST", "/feedback", { projectId: id, formAnswers: { [project.fields[0].id]: "A comment" } }, 201);
    await check("view", "GET", "/outcomes/" + id);
    await check("edit", "PATCH", "/outcomes/" + id, { feedbackIds: [response.id], state: "planned" });
    await check("edit", "PATCH", "/outcomes/" + id + "/" + response.id, { state: "open" });
    await check("own", "POST", feedback + "/reset", { confirm: true });

    const pending = await send();
    const team = await check("view", "GET", members);
    if (permitted.view) {
      assert.equal(team.role, role);
      assert.equal(team.members[0].role, "owner");
      assert.equal(team.invites.length, permitted.own ? 1 : 0);
    }
    await check("own", "POST", members + "/invites", { email: users.other.email, role: "viewer" }, 201);
    await check("own", "DELETE", members + "/invites/" + pending.invite._id);
    await check("own", "PATCH", members + "/" + users.viewer.id, { role: "editor" });
    await check("own", "DELETE", members + "/" + users.other.id, undefined, 404);
    await check("own", "DELETE", members + "/" + (role === "viewer" ? users.editor.id : users.viewer.id));

    await Project.updateOne({ _id: id }, { $set: { slackWebhookEncrypted: "private", slackChannelId: "private" } });
    const config = await check("view", "GET", integrations);
    if (!permitted.own) assert.ok(!JSON.stringify(config).includes("private"));
    await check("own", "GET", integrations + "/slack/channels", undefined, 409);
    await check("own", "POST", integrations + "/slack/install", undefined, 503);
    for (const channel of ["email", "slack"]) {
      await check("own", "PUT", integrations + "/" + channel, { enabled: false, cadence: "daily", disconnect: true });
      await check("own", "POST", integrations + "/" + channel + "/test", {}, channel === "email" ? 503 : 400);
    }
    await check("view", "GET", board);
    await check("view", "GET", ticket + "/evidence");
    await check("edit", "POST", board + "/load-unresolved");
    await check("edit", "GET", board + "/deleted");
    await check("edit", "POST", board + "/restore", { ids: [String(new mongoose.Types.ObjectId())] });
    await check("edit", "POST", board, issue, 201);
    await check("edit", "PUT", ticket, issue);

    const connection = { userId: owner, repository: "team/product", repositoryId: 1, installationId: 2, connectedAt: new Date(), defaultBranch: "main" };
    await Connection.create({ ...connection, projectId: id, pendingRepository: "private/repo" });
    await Connection.create({ ...connection, projectId: created._id, userId: users[role].id, repositoryId: 3, repository: "private/other" });
    const overview = await check("view", "GET", pr);
    if (permitted.view && !permitted.own) {
      assert.deepEqual(overview.repositories, []);
      assert.equal(overview.connection.repository, "team/product");
      assert.ok(!JSON.stringify(overview).includes("private"));
    }
    await check("own", "POST", pr + "/connect", {});
    await check("own", "PUT", pr + "/connection/repository", { repositoryId: 1 });
    const acceptance = "Find the correct result when searching by title.";
    const started = await check("edit", "POST", pr + "/runs", { issueId: card.id, acceptance }, 202);
    const run = permitted.edit ? await Run.findById(started._id) : await Run.create({ projectId: id, userId: owner, issueId: card.id, acceptance, status: "queued" });
    assert.equal(String(run.userId), owner);
    const path = pr + "/runs/" + run.id;
    await check("view", "GET", path);
    await check("view", "GET", path + "/events");
    await check("edit", "POST", path + "/cancel");
    await Run.updateOne({ _id: run.id }, { status: "failed", active: false });
    await check("edit", "POST", path + "/retry", {}, 202);
    await Run.updateOne({ _id: run.id }, { status: "eligible", active: false });
    await check("edit", "POST", path + "/attempt", {}, 202);
    await Run.updateOne({ _id: run.id }, { status: "merged", active: false, branch: "fix" });
    for (const action of ["refresh", "recover", "shipped"]) await check("edit", "POST", path + "/" + action);
    await check("own", "DELETE", pr + "/connection");
    await check("edit", "DELETE", ticket);
    await check("edit", "DELETE", board + "/columns/todo", { confirm: true });
    await check("own", "DELETE", detail);
  });
}

test("concurrent acceptances cannot fill the last seat twice", async () => {
  const first = await send();
  const second = await send("editor", users.other.email);
  const extra = Array.from({ length: Invite.maxMembers - 4 }, () => ({ userId: new mongoose.Types.ObjectId(), role: "viewer" }));
  await Project.updateOne({ _id: project.id }, { $push: { members: { $each: extra } } });
  const accept = (invite, role) => fetch(base + link(invite) + "/accept", { method: "POST", headers: { role } });
  const attempts = await Promise.all([accept(first, "stranger"), accept(second, "other")]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409]);
  const result = await call("owner", "GET", "/members/" + project.id, 200);
  assert.equal(result.members.length, Invite.maxMembers);
  assert.equal(result.invites.length, 1);
});

test("answers owned by someone who left keep their name and can still be edited", async () => {
  const Feedback = require("../models/Feedback");
  const row = await Feedback.create({ projectId: project._id, formAnswers: { [project.fields[0].id]: "Search is slow" } });
  const path = "/outcomes/" + project.id, body = { state: "planned", note: "Soon", owner: "editor", ownerId: users.editor.id };
  await call("owner", "PATCH", path + "/" + row.id, 200, body);
  await call("owner", "DELETE", "/members/" + project.id + "/" + users.editor.id, 200);
  const [item] = (await call("owner", "GET", path + "?state=planned", 200)).items;
  assert.equal(item.ownerId, null);
  assert.equal(item.outcome.owner, "editor");
  await call("owner", "PATCH", path + "/" + row.id, 200, { ...body, note: "Next week", ownerId: item.ownerId });
});

test("viewers read feedback without contact details, and an invite can make them editors", async () => {
  const Feedback = require("../models/Feedback");
  const withEmail = await Project.findByIdAndUpdate(project.id, { $push: { fields: { type: "email", label: "Email" } } }, { returnDocument: "after" });
  const [message, email] = withEmail.fields.map(field => field.id);
  await Feedback.create({ projectId: project._id, formAnswers: { [message]: "Write to reporter@example.com", [email]: "reporter@example.com" } });
  const path = "/feedback/project/" + project.id;
  const seen = await call("viewer", "GET", path, 200);
  assert.equal(seen.length, 1);
  assert.ok(!JSON.stringify(seen).includes("reporter@example.com"));
  assert.ok(JSON.stringify(await call("editor", "GET", path, 200)).includes("reporter@example.com"));
  const raise = async (role, expected) => {
    const result = await send(role, users.viewer.email);
    assert.equal((await call("viewer", "POST", link(result) + "/accept", 200, {})).role, expected);
  };
  await raise("editor", "editor");
  await raise("viewer", "editor");
  assert.equal((await Project.findById(project.id)).members.filter(member => String(member.userId) === users.viewer.id).length, 1);
});
