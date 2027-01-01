// Who can do what in a project. The person who made it is its owner. Editors
// answer feedback and change the form. Viewers only read.
const allowed = { view: ["viewer", "editor"], edit: ["editor"], own: [] };

const memberMatch = (userId, need) => ({ members: { $elemMatch: { userId, role: { $in: allowed[need] } } } });

function listFilter(userId, need = "view") {
  if (!allowed[need]) throw new Error(`Unknown project access: ${need}`);
  return allowed[need].length ? { $or: [{ userId }, memberMatch(userId, need)] } : { userId };
}
const accessFilter = (userId, projectId, need = "view") => ({ _id: projectId, ...listFilter(userId, need) });

function roleOf(project, userId) {
  if (String(project.userId) === String(userId)) return "owner";
  return project.members?.find(member => String(member.userId) === String(userId))?.role || null;
}
module.exports = { accessFilter, listFilter, roleOf };
