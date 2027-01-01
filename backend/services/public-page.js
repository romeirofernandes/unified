const { createHash } = require("node:crypto");
const { Page, Entry, Item, Vote } = require("../models/PublicPage");
const { publicText, reportsFor } = require("./pr-evidence");
const { redact } = require("./feedback-item");

const reserved = new Set("admin api app auth board changelog dashboard docs feedback help home invites login logout new privacy projects public reports settings signin signup status support terms unified widget www".split(" "));
function validSlug(value) {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(value) && !reserved.has(value);
}
function defaults(project) {
  const prefix = redact(project.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 41).replace(/^-|-$/g, "");
  return { enabled: false, slug: (prefix || "project") + "-" + createHash("sha256").update("page:" + project._id).digest("hex").slice(0, 6), tagline: "", changelog: true, board: true };
}
const settingsFor = (project, session) => Page.findById(project._id).select("-_id -__v").session(session).lean()
  .then(page => page || defaults(project));

// Workbench edits, restores and PR transitions all write the issue itself.
// Resolve links at read time so an older update can never overwrite a newer one.
function issuesFor(project) {
  return new Map((project.workbenchIssues || []).filter(issue => !issue.deleted).map(issue => [String(issue._id), issue]));
}
function stateFor(issue) {
  return issue.status === "done" ? "shipped" : issue.status === "in_progress" ? "in_progress" : "planned";
}
function follow(item, issues) {
  if (!item.issueId) return item;
  const issue = issues.get(String(item.issueId));
  return issue ? { ...item, state: stateFor(issue) } : null;
}
async function dashboard(project) {
  const projectId = project._id;
  const [settings, entries, rows] = await Promise.all([
    settingsFor(project),
    Entry.find({ projectId }).select("-projectId -__v").sort({ createdAt: -1, _id: -1 }).lean(),
    Item.find({ projectId }).select("-projectId -__v").sort({ createdAt: -1, _id: -1 }).lean(),
  ]);
  const issues = issuesFor(project);
  const items = rows.map(row => follow(row, issues) || row);
  const written = new Set(entries.map(entry => String(entry.issueId)));
  const listed = new Set(items.map(item => String(item.issueId)));
  const suggestions = { entries: [], items: [] };
  for (const [id, issue] of issues) {
    // Never prefill public copy with an internal description.
    const suggestion = { issueId: issue._id, title: publicText(issue.title, 200), description: "" };
    if (issue.status === "done" && !written.has(id)) {
      const reports = await reportsFor({ projectId, issueId: issue._id }, project);
      const quotes = reports.map(report => publicText(report.text, 200)).filter(Boolean).slice(0, 3);
      suggestions.entries.push({ ...suggestion, quotes });
    } else if (["todo", "in_progress"].includes(issue.status) && !listed.has(id)) {
      suggestions.items.push({ ...suggestion, state: stateFor(issue) });
    }
  }
  return { settings, entries, items, suggestions };
}

const voterHash = (id, token) => createHash("sha256").update(id + ":" + token).digest("hex");

async function removePage(projectId, session) {
  await Page.deleteOne({ _id: projectId }, { session });
  for (const model of [Entry, Item, Vote]) await model.deleteMany({ projectId }, { session });
}
async function clearQuotes(projectId, session, issueIds) {
  await Entry.updateMany({ projectId, ...(issueIds && { issueId: { $in: issueIds } }) }, { $set: { quotes: [] } }, { session });
}

module.exports = { validSlug, settingsFor, issuesFor, follow, dashboard, voterHash, removePage, clearQuotes };
