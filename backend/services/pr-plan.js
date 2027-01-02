const { posix } = require("node:path");
const { limits, large, writablePath, editable, validateAssessment, fail, applyPatch } = require("./pr-policy");
const { modelText } = require("./pr-evidence");

function planFor(value, context) {
  const files = context.files.map(({ path, sha, size }) => ({ path, sha, size }));
  const paths = new Set(files.map(file => file.path));
  const all = new Set(context.tree?.map(file => file.path.toLowerCase()));
  const changed = new Set();
  const steps = [], progress = [];
  const legacy = Array.isArray(value?.plan) && value.plan.every(item => typeof item === "string");
  const invalid = detail => Object.assign(fail("The proposed plan is outside the file or step limits. Name the components and split the issue into smaller tasks."), { detail });
  const locked = new Set(context.files.filter(file => !editable(file)).map(file => file.path));
  if (!Array.isArray(value?.plan) || value.plan.length > 6) throw invalid("Plan between 1 and 6 steps.");
  const plan = legacy && value.suitable ? [{ title: value.plan.join(" "), reads: [...paths], changes: [...paths].filter(writablePath) }] : value.plan;
  for (const item of value.suitable ? plan : []) {
    const { title, reads, changes } = item || {};
    if (typeof title !== "string" || !title.trim() || title.length > 1000 || !Array.isArray(reads) || !Array.isArray(changes)
      || !changes.length || changes.length > limits.changedFiles || new Set(changes).size !== changes.length
      || new Set([...reads, ...changes]).size > 6) throw invalid("Each step needs a title, 1 to 3 distinct changed files, and at most 6 files read and changed together.");
    const unread = reads.find(path => !paths.has(path));
    if (unread) throw Object.assign(invalid(`${unread} was not provided, so a step cannot read it.`), { needs: unread });
    for (const path of changes) {
      if (!writablePath(path) || locked.has(path)) throw invalid(`${path} cannot be changed. Plan around it, or return suitable: false.`);
      if (!paths.has(path)) {
        const folder = posix.dirname(path);
        // Create only beside assessed source. An unselected blob or symlink cannot be overwritten.
        if (!context.tree || all.has(path.toLowerCase()) || !files.some(file => !file.newFile && posix.dirname(file.path) === folder)
          || /(?:Test|Spec)(?:[A-Z.]|$)/.test(path)) throw Object.assign(invalid(`${path} cannot be created. A new file must sit beside a provided file and not exist already.`), all.has(path.toLowerCase()) && { needs: path });
        files.push({ path, newFile: true, size: 0 });
        paths.add(path);
        all.add(path.toLowerCase());
      }
      changed.add(path);
    }
    steps.push({ title: modelText(title, 240), files: [...new Set([...reads, ...changes])], status: "waiting", reason: "", commitSha: "" });
    progress.push({ changes });
  }
  if (changed.size > large.changedFiles) throw invalid("Change at most 12 files in total.");
  const assessment = validateAssessment({ ...value, plan: legacy ? value.plan : steps.map(step => step.title) }, files);
  assessment.reason = modelText(assessment.reason, 2000);
  if (!assessment.suitable && typeof value.question === "string" && value.question.trim()) assessment.question = modelText(value.question.trim(), 300);
  return { assessment, steps, progress, files, size: steps.length > 1 ? "large" : "small" };
}
function replay(files, patch, budget = large) {
  if (!patch.length) return files;
  const changed = applyPatch(files, patch, budget);
  return files.map(file => changed.find(item => item.path === file.path) || file);
}
async function loadFiles(run, d, api, trace) {
  return Promise.all(run.files.map(file => file.newFile ? { ...file, content: "" } : d.sourceFile(run, api, file, d.Blob, trace)));
}
module.exports = { planFor, replay, loadFiles };
