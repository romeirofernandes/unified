const Feedback = require("../models/Feedback");
const { redact } = require("./feedback-item");
const { scrub } = require("./pr-checks");

function publicText(value, limit = 320) {
  const text = scrub(redact(String(value || "").normalize("NFKC").replace(/\p{Cf}/gu, "")), 16000)
    .replace(/\b(?:token|password|passcode|api[ _-]?key|secret)\s+(?:is\s+)?\S+/gi, "[removed]")
    .replace(/\S+/gu, word => /@|:\/\/|www\.|[\p{L}\d-]\.[\p{L}]{2,}\b|#\d|(?:^|\W)\/\S+|[\w-]{24}/iu.test(word) ? "[removed]" : word)
    .replace(/(?:\+?\d[\s().-]*){7,}/g, "[phone] ")
    .replace(/\b\p{Lu}[\p{L}'’-]+(?:[ \t]+\p{Lu}[\p{L}'’-]+)+/gu, "[name]")
    .replace(/\b(?:my name is|i am|i['’]m|this is|regards|thanks,|reported by|ask|mr\.?|ms\.?|mrs\.?|dr\.?|name:|signed|contact|hi|hello)\s+[\p{L}'’-]+/giu, "[name]")
    .replace(/[\r\n]+\s*[-–—]?\s*\p{Lu}\p{Ll}+\s*$/u, "")
    .replace(/[^\p{L}\p{M}\p{N} .,!?'"’():;\s-]/gu, " ")
    .replace(/\s+/g, " ").trim()
    .replace(/^(?:-+|\d+[.)])\s+/, "");
  return text.length > limit ? text.slice(0, limit - 1) + "…" : text;
}

// The model needs the real wording, names of components and colors. Only contact details and secrets go.
function modelText(value, limit = 320) {
  const text = scrub(redact(String(value || "").normalize("NFKC").replace(/\p{Cf}/gu, "")), 16000)
    .replace(/\b(?:token|password|passcode|api[ _-]?key|secret)\s+is\s+\S+/gi, "[removed]")
    .replace(/(?<![\w#])\+?\d(?:[\s().-]{0,2}\d){8,}(?!\w)/g, "[phone]");
  return text.length > limit ? text.slice(0, limit - 1) + "…" : text;
}

function linked(run, project) {
  const issue = project.workbenchIssues?.find(item => String(item._id) === String(run.issueId) && !item.deleted);
  return { projectId: run.projectId, $or: [{ issueIds: run.issueId }, { _id: { $in: issue?.responseIds || [] } }] };
}
async function pinsFor(run, project) {
  const rows = await Feedback.find({ ...linked(run, project), "pins.0": { $exists: true } })
    .sort({ timestamp: -1 }).limit(5).select("pins").lean();
  return rows.flatMap(row => Array.isArray(row.pins) ? row.pins : []).filter(Boolean).slice(0, 10)
    .map(pin => ({ component: modelText(pin.component, 120), text: modelText(pin.text, 80), selector: modelText(pin.selector, 150) }));
}
async function reportsFor(run, project) {
  const fields = project.fields.filter(field => ["text", "textarea"].includes(field.type)
    && !/name|contact|email|phone|address|user|company|url|website/i.test(field.label));
  if (!fields.length) return [];
  const rows = await Feedback.find(linked(run, project)).sort({ timestamp: -1, _id: -1 }).limit(5).select("formAnswers timestamp").lean();
  return rows.map(row => ({
    text: publicText(fields.map(field => row.formAnswers?.[field._id]).filter(value => typeof value === "string").join(" ")),
    createdAt: row.timestamp,
  })).filter(report => report.text);
}
async function runEvidence(run, project) {
  const verdicts = { yes: 0, no: 0, waiting: 0 };
  const counts = await Feedback.aggregate([
    { $match: { ...linked(run, project), $and: [{ $or: [
      { shippedIssueIds: run.issueId }, { "outcome.state": "fixed", "outcome.notifiedAt": { $type: "date" } },
    ] }] } },
    { $group: { _id: "$verdict.answer", count: { $sum: 1 } } },
  ]);
  for (const row of counts) verdicts[["yes", "no"].includes(row._id) ? row._id : "waiting"] += row.count;
  const test = { status: "none", path: "", reason: "", beforeUrl: "", afterUrl: "", ...run.evidence?.test };
  return { reports: run.evidence?.reports ?? await reportsFor(run, project), test, verdicts };
}
module.exports = { publicText, modelText, pinsFor, reportsFor, runEvidence };
