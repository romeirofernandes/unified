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
  app.use("/public", require("../routes/public"));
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

const token = "a".repeat(32);
const pagePath = () => "/public/" + project.id;
const enable = () => save({ slug: project.id, enabled: true });
const get = (status = 200, voter = token) => call(null, "GET", pagePath(), status, undefined, { "X-Voter": voter });
const vote = (id, voted, status = 200, voter = token) =>
  call(null, "POST", pagePath() + "/items/" + id + "/vote", status, { voted }, { "X-Voter": voter });

test("suggestions use linked free text only and publication exposes only reviewed fields", async () => {
  const issueId = project.workbenchIssues[0]._id;
  const [message, email, name] = project.fields;
  const rows = await Feedback.create(Array.from({ length: 4 }, (_, i) => ({
    projectId: project.id, issueIds: i ? [issueId] : [], timestamp: new Date(100000 + i),
    formAnswers: { [message.id]: "Search failed for Sample Person test@example.com https://example.invalid " + "word ".repeat(60),
      [email.id]: "private mailbox", [name.id]: "private identity" },
    outcome: { state: "fixed", decidedAt: new Date(), owner: "private owner", note: "private note" },
  })));
  await Project.updateOne({ _id: project.id }, { $set: { "workbenchIssues.0.responseIds": [rows[0]._id] } });
  const { suggestions } = await read();
  assert.equal(suggestions.entries.length, 1);
  assert.deepEqual(suggestions.items.map(i => i.state), ["planned", "in_progress"]);
  const { title, quotes } = suggestions.entries[0];
  assert.equal(quotes.length, 3);
  assert.ok(quotes.every(q => q.includes("Search failed") && q.length <= 200));
  assert.doesNotMatch(JSON.stringify(suggestions), /private|Sample|Person|example|internal/);
  await enable();
  assert.deepEqual((await get()).changelog, []);
  assert.deepEqual((await get()).board, []);
  const draft = await add("entries", { issueId, title, quotes, body: "Fixed it" });
  assert.equal(draft.status, "draft");
  assert.equal((await read()).suggestions.entries.length, 0);
  assert.deepEqual((await get()).changelog, []);
  const url = manage + "/entries/" + draft._id;
  const edited = await call("editor", "PATCH", url, 200, { quotes: ["Edited quote Sample Person test@example.com", quotes[0]] });
  await call("editor", "PATCH", url, 200, { status: "published" });
  const page = await get();
  assert.deepEqual(page.changelog[0].quotes, edited.quotes);
  assert.doesNotMatch(JSON.stringify(page), /private|Sample|Person|example|internal|issueId|projectId|1970|_id/);
  await call("editor", "PATCH", url, 200, { status: "draft" });
  assert.deepEqual((await get()).changelog, []);
});

test("disabled pages and sections, hidden and shipped items cannot take votes", async () => {
  const hidden = await add("items", { title: "Private" });
  const shipped = await add("items", { title: "Done", hidden: false, state: "shipped" });
  const item = await add("items", { title: "Next", hidden: false });
  const unknown = await get(404);
  await save({ slug: project.id });
  assert.deepEqual(await get(404), unknown);
  await vote(item._id, true, 404);
  await enable();
  assert.equal((await get()).board.length, 2);
  for (const row of [hidden, shipped]) await vote(row._id, true, 404);
  await save({ changelog: false, board: false });
  const result = await get();
  assert.equal(result.board, null);
  assert.equal(result.changelog, null);
  await vote(item._id, true, 404);
});

test("workbench edits, shipping, reopening and deletion follow the linked issue", async () => {
  const issueId = project.workbenchIssues[1].id;
  const item = await add("items", { issueId, title: "Reviewed", description: "Copy", hidden: false });
  const url = "/workbench/" + project.id + "/" + issueId;
  await enable();
  assert.equal((await read()).suggestions.items.length, 1);
  await call("editor", "PUT", url, 200, { title: "Other", description: "Internal", status: "in_progress" });
  assert.equal((await get()).board[0].state, "in_progress");
  await vote(item._id, true);
  await Project.updateOne({ _id: project.id, "workbenchIssues._id": issueId }, { $set: { "workbenchIssues.$.status": "done" } });
  assert.equal((await get()).board[0].state, "shipped");
  await vote(item._id, false, 404);
  await call("editor", "PUT", url, 200, { title: "Other", description: "", status: "todo" });
  assert.deepEqual((await get()).board[0], { id: item._id, title: "Reviewed", description: "Copy", state: "planned", votes: 1, voted: true });
  await call("editor", "DELETE", url, 200);
  assert.deepEqual((await get()).board, []);
  assert.equal((await read()).items[0].hidden, false);
  await vote(item._id, true, 404);
});

test("cross-origin reads vary by voter and concurrent votes are idempotent and item-specific", async () => {
  await enable();
  const first = await add("items", { title: "One", hidden: false });
  const second = await add("items", { title: "Two", hidden: false });
  const origin = "https://example.invalid";
  const preflight = await fetch(base + pagePath(), { method: "OPTIONS", headers: { origin, "Access-Control-Request-Headers": "X-Voter, Content-Type", "Access-Control-Request-Method": "POST" } });
  assert.match(preflight.headers.get("access-control-allow-headers"), /X-Voter/i);
  const response = await fetch(base + pagePath(), { headers: { origin } });
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  assert.match(response.headers.get("vary"), /X-Voter/i);
  assert.match(response.headers.get("cache-control"), /private/);
  await vote(first._id, true, 400, "short");
  await vote(first._id, "true", 400);
  const race = (voted, distinct) => Promise.all(Array.from({ length: 8 }, (_, i) => vote(first._id, voted, 200, distinct ? token + i : token)));
  assert.ok((await race(true, false)).every(r => r.votes === 1));
  await vote(second._id, true);
  const votes = await Vote.find({ projectId: project.id }).lean();
  assert.equal(new Set(votes.map(v => v.voter)).size, 2);
  assert.doesNotMatch(JSON.stringify(votes), /aaaaaaaa|127\.0\.0\.1/);
  await race(true, true);
  assert.equal((await get()).board.find(row => row.id === first._id).votes, 9);
  assert.ok((await get(200, token + "new")).board.every(row => !row.voted));
  await race(false, false);
  assert.equal(await Vote.countDocuments({ itemId: first._id }), 8);
  assert.equal((await Item.findById(first._id)).votes, 8);
  await call("editor", "DELETE", manage + "/items/" + first._id, 200);
  assert.equal(await Vote.countDocuments({ itemId: first._id }), 0);
});

for (const account of [false, true]) test("reset removes quotes and deletion cleans up " + (account ? "account" : "project"), async () => {
  await enable();
  for (const status of ["draft", "published"]) await add("entries", { title: "Test", status, quotes: ["Original"] });
  const item = await add("items", { title: "Next", hidden: false });
  await vote(item._id, true);
  await resetFeedback({ _id: project.id });
  assert.deepEqual((await read()).entries.map(row => row.quotes), [[], []]);
  assert.deepEqual((await get()).changelog[0].quotes, []);
  assert.equal((await get()).board[0].votes, 1);
  if (account) await deleteAccount(users.owner.firebaseUid, "fake", async () => {});
  else await deleteProject({ _id: project.id });
  assert.equal(await Page.findById(project.id), null);
  for (const model of [Entry, Item, Vote]) assert.equal(await model.countDocuments({ projectId: project.id }), 0);
});

test("a failed vote insert rolls back the count and hides database errors", async t => {
  await enable();
  const item = await add("items", { title: "Next", hidden: false });
  t.mock.method(Vote, "create", async () => { throw new Error("private database error"); });
  const response = await vote(item._id, true, 500);
  assert.doesNotMatch(JSON.stringify(response), /private/);
  assert.equal((await get()).board[0].votes, 0);
  assert.equal(await Vote.countDocuments({ itemId: item._id }), 0);
});

test("public lists include the newest 50 published entries and 100 visible items", async () => {
  await enable();
  const rows = Array.from({ length: 105 }, (_, i) => ({ projectId: project.id, title: String(i), createdAt: new Date(1000 + i) }));
  await Item.insertMany(rows.map(row => ({ ...row, hidden: false })));
  await Entry.insertMany(rows.map(row => ({ ...row, status: "published", publishedAt: row.createdAt })));
  const page = await get();
  assert.equal(page.changelog.length, 50);
  assert.equal(page.changelog.at(-1).title, "55");
  assert.equal(page.board.length, 100);
  assert.equal(page.board.at(-1).title, "5");
});
