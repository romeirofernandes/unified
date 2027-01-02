// Provider schemas guarantee shape; pr-policy still validates scope and exact source edits.
const selection = {
  type: "object", additionalProperties: false, required: ["paths"],
  properties: { paths: { type: "array", items: { type: "string" } } },
};
const assessment = {
  type: "object", additionalProperties: false, required: ["suitable", "category", "reason", "plan", "missing", "search", "question"],
  properties: {
    suitable: { type: "boolean" },
    category: { type: "string", enum: ["ui_copy", "ui_style", "ui_behavior", "documentation", "unsupported"] },
    missing: selection.properties.paths, search: selection.properties.paths,
    question: { type: "string" },
    reason: { type: "string" }, plan: { type: "array", items: {
      type: "object", additionalProperties: false, required: ["title", "reads", "changes"],
      properties: { title: { type: "string" }, reads: selection.properties.paths, changes: selection.properties.paths },
    } },
  },
};
const patch = {
  type: "object", additionalProperties: false, required: ["edits", "missing", "search"],
  properties: { missing: selection.properties.paths, search: selection.properties.paths, edits: { type: "array", items: {
    type: "object", additionalProperties: false, required: ["path", "before", "after"],
    properties: { path: { type: "string" }, before: { type: "string" }, after: { type: "string" } },
  } } },
};
const review = {
  type: "object", additionalProperties: false, required: ["approved", "reason"],
  properties: { approved: { type: "boolean" }, reason: { type: "string" } },
};
const test = {
  type: "object", additionalProperties: false, required: ["content"],
  properties: { content: { type: "string" } },
};
module.exports = { test, selection, assessment, patch, review };
