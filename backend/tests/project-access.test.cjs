const test = require("node:test");
const assert = require("node:assert/strict");
const { accessFilter, listFilter, roleOf } = require("../services/project-access");

test("owners always match and members match only what their role allows", () => {
  const roles = filter => filter.$or?.[1].members.$elemMatch.role.$in;
  assert.deepEqual(roles(accessFilter("u", "p", "view")), ["viewer", "editor"]);
  assert.deepEqual(roles(accessFilter("u", "p", "edit")), ["editor"]);
  assert.deepEqual(accessFilter("u", "p", "own"), { _id: "p", userId: "u" });
  assert.throws(() => listFilter("u", "admin"), /Unknown project access/);
});
test("a role comes from ownership first, then membership", () => {
  const project = { userId: "a", members: [{ userId: "b", role: "viewer" }] };
  assert.deepEqual(["a", "b", "c"].map(id => roleOf(project, id)), ["owner", "viewer", null]);
});
