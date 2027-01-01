const { createHash } = require("node:crypto");
const limits = { files: 16, fileBytes: 512 * 1024, contextBytes: 4 * 1024 * 1024, changedFiles: 3, changedLines: 200, edits: 12, treeFiles: 25000 };
const large = { changedFiles: 12, changedLines: 800, edits: 60 };
const fail = (message, status = 422) => Object.assign(new Error(message), { status });
function repositoryName(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(value) || /\/\.{1,2}$/.test(value)) throw fail("Enter a repository as owner/repository.", 400);
  return value;
}
function safePath(path) {
  const words = typeof path === "string" ? path.replace(/([a-z0-9])([A-Z])/g, "$1/$2") : "";
  return typeof path === "string" && path.length <= 240 && /^[\w./-]+$/.test(path) && !sensitive(path) && !path.startsWith("/") && !path.split("/").some(part => !part || part === "." || part === ".." || part.startsWith(".")) && !/[\\\x00-\x1f]/.test(path)
    && !/(^|[\/_.-])(auth(?:entication|orization)?|login|signup|sign[-_]?in|session|tokens?|secrets?|credentials?|password|permissions?|payments?|billing|checkout|stripe|razorpay|middleware|server|backend|api|migrations?|database|schema|config|lock|vendor|dist|build|node_modules)([\/_.-]|$)/i.test(words)
    && /\.(jsx?|tsx?|css|md|mdx)$/.test(path);
}
function writablePath(path) {
  return safePath(path) && !/(^|[\/_.-])(test|tests|spec|specs|__tests__|__snapshots__)([\/_.-]|$)/i.test(path)
    && (/\.(md|mdx|jsx|tsx|css)$/.test(path) || browserScript(path))
    && !/(^|\/)(route|layout)\.(jsx?|tsx?)$/.test(path);
}
// Hooks and helpers live in plain scripts, and so does most server code. Only client folders count.
function browserScript(path) {
  const words = path.replace(/([a-z0-9])([A-Z])/g, "$1/$2");
  return /\.(js|ts)$/.test(path) && !/\.d\.ts$/.test(path)
    && /(^|\/)(src|app|client|frontend|web|components|hooks|lib|utils|helpers|features|ui)\//.test(path)
    && !/(^|[\/_.-])(routes?|router|controllers?|models?|services?|functions?|workers?|jobs?|cron|queues?|db|prisma|drizzle|scripts?|bin|tools?|cli|lambda|webhooks?|actions?|graphql|trpc|resolvers?|handlers?|instrumentation|setup)([\/_.-]|$)/i.test(words);
}
const serverOnly = /["']use server["']|\bmodule\.exports\b|(?:\bfrom|\bimport|\brequire\(|\bimport\()\s*["'](?:node:[^"']*|(?:server-only|next\/headers|fs|child_process|https?|net|os|path|crypto|express|fastify|koa|hono|mongoose|mongodb|pg|mysql2?|@prisma\/client|drizzle-orm|firebase-admin|jsonwebtoken|bcrypt(?:js)?)(?:\/[^"']*)?)["']/;
// A name cannot prove where code runs, so scripts and pages are also read before they can change.
function editable(file) {
  return writablePath(file.path) && !(/(\.(js|ts)|(^|\/)page\.[jt]sx?)$/.test(file.path) && serverOnly.test(file.content || ""));
}
const risky = [serverOnly, /\bfetch\s*\(/, /\beval\s*\(/, /\bnew\s+Function\b/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bsendBeacon\b/, /\bdangerouslySetInnerHTML\b/, /\bdocument\.cookie\b/, /\bprocess\.env\b/].map(item => new RegExp(item.source, "g"));
function addsRisk(path, before, after) {
  return !/\.(md|mdx|css)$/.test(path) && risky.some(item => (after.match(item)?.length || 0) > (before.match(item)?.length || 0));
}
function sensitive(content) {
  return /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}|sk-[a-zA-Z0-9]{20,}|AKIA[A-Z0-9]{16}|AIza[a-zA-Z0-9_-]{30,})/.test(content);
}
function fingerprint(issue) {
  return createHash("sha256").update(JSON.stringify([issue.title, issue.description || ""])).digest("hex");
}
function validateAssessment(value, files) {
  if (!value || typeof value.suitable !== "boolean" || typeof value.reason !== "string" || !value.reason.trim() || value.reason.length > 2000 || !Array.isArray(value.plan) || value.plan.length > 6 || value.plan.some(item => typeof item !== "string" || item.length > 1000)) throw fail("The assessment was incomplete. Try a new assessment.");
  const categories = ["ui_copy", "ui_style", "ui_behavior", "documentation"];
  if (value.suitable && (!categories.includes(value.category) || !value.plan.length || !files.some(file => writablePath(file.path)))) throw fail("This issue falls outside the supported scope.");
  return { suitable: value.suitable, category: categories.includes(value.category) ? value.category : "unsupported", reason: value.reason.trim(), plan: value.plan };
}
function applyPatch(files, edits, budget = limits) {
  if (!Array.isArray(edits) || !edits.length || edits.length > budget.edits) throw fail("The proposed patch is empty or too large.");
  const originals = new Map(files.map(file => [file.path, file]));
  const updated = new Map();
  let lines = 0;
  for (const edit of edits) {
    if (!edit || !originals.has(edit.path) || !editable(originals.get(edit.path)) || typeof edit.before !== "string" || typeof edit.after !== "string" || edit.before === edit.after || sensitive(edit.after)) throw fail("The proposed patch touches unsupported content.");
    const content = updated.get(edit.path) ?? originals.get(edit.path).content;
    const creating = !!originals.get(edit.path).newFile && content === "";
    if (creating !== (edit.before === "")) throw fail("Only a planned new file can have an empty match. Review the proposed files.");
    const index = content.indexOf(edit.before);
    if (index < 0 || (!creating && content.indexOf(edit.before, index + 1) >= 0)) throw fail(`A patch must match exactly one location in the saved file. The text for ${edit.path} ${index < 0 ? "was not found" : "appears more than once"}.`);
    const result = content.slice(0, index) + edit.after + content.slice(index + edit.before.length);
    if (!result.trim() || sensitive(result) || result.includes("\0") || Buffer.byteLength(result) > limits.fileBytes) throw fail("The proposed patch removes a file or exceeds its size limit.");
    if (addsRisk(edit.path, originals.get(edit.path).content, result)) throw fail(`The proposed patch adds a network call, environment access or unsafe code to ${edit.path}.`);
    // Count both sides, conservatively, rather than trusting a model's estimate.
    lines += edit.before.split("\n").length + edit.after.split("\n").length;
    updated.set(edit.path, result);
  }
  if (updated.size > budget.changedFiles || lines > budget.changedLines) throw fail(`This fix exceeds the ${budget.changedFiles}-file / ${budget.changedLines}-line limit. Split the issue into smaller tasks.`);
  if ([...updated].some(([path, content]) => content === originals.get(path).content)) throw fail("The patch cancels itself out.");
  return [...updated].map(([path, content]) => ({ path, content, sha: originals.get(path).sha }));
}
module.exports = { large, limits, fail, repositoryName, safePath, writablePath, editable, sensitive, fingerprint, validateAssessment, applyPatch };
