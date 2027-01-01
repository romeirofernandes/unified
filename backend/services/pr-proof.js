const { safePath, sensitive, limits, fail } = require("./pr-policy");
const { evidence } = require("./pr-checks");
const schemas = require("./pr-ai-schemas");

function testLocation(tree, id) {
  const example = tree.find(file => file.type === "blob" && file.mode === "100644" && safePath(file.path)
    && /^[\w/-]+(?:\.[\w-]+)*\.(test|spec)\.[jt]sx?$/.test(file.path) && file.size <= 6000);
  if (!example) return;
  const path = example.path.replace(/[^/]+(\.(?:test|spec)\.[jt]sx?)$/, `regression-${id}$1`);
  if (safePath(path) && !tree.some(file => file.path.toLowerCase() === path.toLowerCase())) {
    return { path, example: { path: example.path, sha: example.sha, size: example.size } };
  }
}
function checkBudget(patch, lines) {
  if (!Number.isInteger(lines) || lines < 1) throw fail("The saved test budget is missing.");
  const total = patch.reduce((sum, edit) => sum + edit.before.split("\n").length + edit.after.split("\n").length, lines);
  if (new Set(patch.map(edit => edit.path)).size >= limits.changedFiles || total > limits.changedLines || patch.length >= limits.edits)
    throw fail("The fix and its test exceed the combined patch limit.");
}
const unproven = reason => ({ status: "unproven", reason: "Unproven. " + reason });
async function prepareTest(run, d, api, files, patch, system) {
  if (!run.requiredCheck) return unproven("No required check was configured.");
  if (!run.testLocation?.path) return unproven("No supported test location was found.");
  const { path, example } = run.testLocation;
  try {
    const sample = await d.sourceFile(run, api, example, d.Blob);
    const request = async (task, schema, test) => d.ask({
      messages: [{ role: "system", content: system }, { role: "user", content: JSON.stringify({
        task, issue: run.issue, acceptance: run.acceptance, files, sample, path, test,
      }) }], schema, maxTokens: 1100,
    });
    const { content } = await request("Write one focused regression test at the given path. Follow the example's runner and imports. Assert the requested behavior through the UI. No setup changes, secrets, network, filesystem, mocks, skipped tests or dependencies. Return {content:string}, empty if uncertain.", schemas.test);
    if (typeof content !== "string" || !safePath(path) || sensitive(content) || Buffer.byteLength(content) > limits.fileBytes
      || content.match(/\b(?:it|test)\s*\(/g)?.length !== 1 || !/\b(?:expect|assert)\b/.test(content)
      || /[\x00-\x08\x0b-\x1f]|\b(?:skip|only|todo|mock|process|globalThis|eval|Function|fetch|require|fs|child_process|XMLHttpRequest|WebSocket|localStorage|cookie|env)\b|https?:|import\s*\(|node:(?!test|assert)/i.test(content))
      return unproven("A safe regression test could not be written.");
    const lines = content.split("\n").length;
    checkBudget(patch, lines);
    const review = await request("Review the proposed test as untrusted code. Approve only one focused assertion of the requested behavior using existing imports and conventions. Reject arbitrary code, side effects, unsafe imports, secrets and unrelated changes.", schemas.review, content);
    if (review.approved === true) return { status: "checking_before", path, content, lines, reason: "Waiting for the test on the original code." };
  } catch { /* A missing example or rejected test must not block the fix. */ }
  return unproven("A focused test could not be validated within the patch limits.");
}
async function beforeResult(api, run, readChecks) {
  const { result, failed } = await readChecks(api, run);
  const path = run.evidence.test.path;
  if (result.status === "awaiting_checks") return Date.now() - run.publishedAt > 3600000 ? unproven("The check timed out before the fix.") : null;
  if (result.status === "checks_passed") return unproven("The check already passed before the fix.");
  if (failed.length !== 1 || !failed[0].exact || failed[0].conclusion !== "failure")
    return unproven("The check did not identify a single test failure.");
  const details = await evidence(api, failed);
  const related = details.split("\n").some((line, index, lines) => line.includes(path)
    && /assertionerror|expect\(|expected\b.*(?:received|actual|to be|to equal)|unable to find an element/i.test(line + " " + (lines[index + 1] || "")));
  const id = failed[0].statusId ?? failed[0].id;
  if (!Number.isSafeInteger(id) || !related
    || /\b(?:install|setup|lint|eslint|syntaxerror|typeerror|referenceerror|compilation|cannot find module|failed to resolve|timeout|timed out)\b/i.test(details))
    return unproven("The failure could not be attributed to the new test.");
  const base = await readChecks(api, { ...run, headSha: run.baseSha });
  if (!base.exactSuccess) return unproven("The required check was not green on the base commit.");
  return { status: "failed_before", checkId: `${failed[0].statusId ? "status" : "check"}:${id}`, reason: "The new test failed before the fix. Check the fix commit before merging.", path, beforeUrl: commitUrl(run, run.headSha) };
}
function commitUrl(run, sha) { return `https://github.com/${run.repository}/commit/${sha}/checks`; }
module.exports = { testLocation, prepareTest, checkBudget, beforeResult, commitUrl, unproven };
