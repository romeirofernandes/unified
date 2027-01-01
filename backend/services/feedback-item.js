const { roleOf } = require("./project-access");
const { canReply } = require("./feedback-subscriptions");

// Removed questions and issue titles derived from free text can contain email too.
function redact(value) {
  if (typeof value !== "string") return value;
  return value.replace(/\S+/g, token => token.includes("@") && token.includes(".") ? "[email]" : token);
}

function itemFor(project, row) {
  const linked = new Set(row.issueIds?.map(String));
  const issues = (project.workbenchIssues || [])
    .filter(issue => !issue.deleted && (linked.has(String(issue._id)) || issue.responseIds?.some(id => String(id) === String(row._id))))
    .map(({ _id, title, status }) => ({ _id, title: redact(title), status }));
  const privateFields = new Set(project.fields.filter(field => field.type === "email").map(field => String(field._id)));
  const formAnswers = Object.fromEntries(Object.entries(row.formAnswers || {})
    // Current form fields accept scalar answers only. Legacy mixed values can
    // contain addresses in nested keys as well as values.
    .filter(([id, value]) => !privateFields.has(id) && !id.includes("@") && ["string", "number", "boolean"].includes(typeof value))
    .map(([id, value]) => [id, redact(value)]));
  const outcome = row.outcome && {
    state: row.outcome.state, note: redact(row.outcome.note), owner: redact(row.outcome.owner),
    decidedAt: row.outcome.decidedAt, notifiedAt: row.outcome.notifiedAt ?? null,
  };
  // Someone who left keeps their name on old answers, but can no longer be assigned.
  const owned = row.outcome?.ownerId && roleOf(project, row.outcome.ownerId);
  return { _id: row._id, createdAt: row.timestamp, formAnswers, issues, outcome: outcome ?? null, canReply: canReply(project, row),
    dueAt: row.outcome?.dueAt ?? null, ownerId: owned ? row.outcome.ownerId : null,
    verdict: row.verdict ? { answer: row.verdict.answer, note: redact(row.verdict.note), at: row.verdict.at } : null,
    proposal: row.proposal ? { state: row.proposal.state, note: redact(row.proposal.note), by: redact(row.proposal.by), at: row.proposal.at } : null,
    pins: row.pins ?? [], context: row.context ?? null, hasScreenshot: row.hasScreenshot === true };
}

function mainMessage(fields, answers) {
  const answered = fields.filter(field => field.type !== "email" &&
    ["number", "string"].includes(typeof answers[field._id]) && String(answers[field._id]).trim());
  const primary = answered.find(field => field.type === "textarea") ||
    answered.find(field => field.type === "text") || answered[0];
  return primary ? redact(String(answers[primary._id])) : "";
}

module.exports = { itemFor, redact, mainMessage };
