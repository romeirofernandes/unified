const Feedback = require("../models/Feedback");
const { itemFor, redact } = require("./feedback-item");

const stop = new Set(("the and are for from when with have has was this that there here but can could would should "
  + "you your our please just really still very want need like after before about into using get able every "
  + "app issue problem help thanks thank email private").split(" "));

function clean(text) {
  return redact(text || "")
    .replace(/\S+/g, token => token.includes("@") || /^https?:\/\//i.test(token) ? "[private]" : token)
    .replace(/\+?\d[\d ().-]{6,}\d/g, "[private]")
    .replace(/\b(?:my name is|name:|address:)\s*[^,;.!?\n]+/gi, "[private]");
}

function messageReader(project) {
  const hidden = new Set(project.fields.filter(field => !["text", "textarea"].includes(field.type)
    || /\b(name|email|phone number|address|contact|handle)\b|^phone$/i.test(field.label)).map(field => String(field._id)));
  return row => Object.entries(row.formAnswers || {})
    .filter(([key, value]) => !hidden.has(key) && !/@|^(name|email|phone|address|contact|handle)$/i.test(key) && typeof value === "string")
    .map(([, value]) => clean(value)).join("\n").trim().slice(0, 3000);
}

function words(text) {
  const tokens = text.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]{3,}/gu) || [];
  return new Set(tokens.filter(word => !stop.has(word)).map(word => {
    if (word.length < 5) return word;
    return word.replace(/ies$/, "y").replace(/(ch|sh|x|ss)es$/, "$1")
      .replace(/(?<!s)s$/, "").replace(/^(.{4,}?)(ing|ed)$/, "$1").replace(/([^aeiouls])\1$/, "$1");
  }));
}

function rank(project, text, candidates) {
  const target = words(text);
  const frequency = new Map();
  for (const { terms } of candidates) {
    for (const term of terms) frequency.set(term, (frequency.get(term) || 0) + 1);
  }
  const weight = term => 1 + Math.log((1 + candidates.length) / (1 + (frequency.get(term) || 0)));
  const total = terms => [...terms].reduce((sum, term) => sum + weight(term), 0);
  const targetWeight = total(target);
  const matches = [];
  for (const { terms, linked, row, value } of candidates) {
    const shared = [...terms].filter(term => target.has(term));
    if (!linked && shared.length < 2) continue;
    // Weighted Dice penalises extra details on either side of a match.
    const overlap = 2 * total(shared) / (targetWeight + total(terms) || 1);
    const score = linked ? 0.78 + 0.22 * overlap : overlap;
    if (score < 0.5) continue;
    const { _id, createdAt, outcome: { state, note, decidedAt }, verdict } = itemFor(project, row);
    matches.push({ _id, text: value, createdAt, outcome: { state, note, decidedAt }, verdict, score: +score.toFixed(3) });
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 5);
}

async function decisionMemory(project, response) {
  const message = messageReader(project);
  const text = message(response);
  const rows = await Feedback.find({ projectId: project._id, _id: { $ne: response._id }, "outcome.decidedAt": { $lte: new Date() } })
    .sort({ "outcome.decidedAt": -1, _id: -1 }).limit(500).select("formAnswers timestamp issueIds outcome verdict").lean();
  const issues = new Set(response.issueIds?.map(String));
  const related = new Set();
  for (const issue of project.workbenchIssues || []) {
    if (issue.deleted) {
      issues.delete(String(issue._id));
      continue;
    }
    if (!issues.has(String(issue._id)) && !issue.responseIds?.some(id => String(id) === String(response._id))) continue;
    issues.add(String(issue._id));
    for (const id of issue.responseIds || []) related.add(String(id));
  }
  // Resolve issue links once, instead of scanning every issue for every candidate.
  const withoutIssues = { ...project, workbenchIssues: [] };
  const candidates = rows.map(row => {
    const value = message(row);
    return {
      linked: related.has(String(row._id)) || row.issueIds?.some(id => issues.has(String(id))),
      terms: words(value), row, value,
    };
  });
  return { text, matches: rank(withoutIssues, text, candidates) };
}

module.exports = { decisionMemory, clean };
