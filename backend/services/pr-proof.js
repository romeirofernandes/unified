const { builtinModules } = require("node:module");
const { posix } = require("node:path");
const { safePath, sensitive, limits, large, fail } = require("./pr-policy");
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
function checkBudget(patch, lines, budget = limits) {
  if (!Number.isInteger(lines) || lines < 1) throw fail("The saved test budget is missing.");
  const total = patch.reduce((sum, edit) => sum + edit.before.split("\n").length + edit.after.split("\n").length, lines);
  if (new Set(patch.map(edit => edit.path)).size >= budget.changedFiles || total > budget.changedLines || patch.length >= budget.edits)
    throw fail("The fix and its test exceed the combined patch limit.");
}
// A generated test may only import what the example test already does, or the files being fixed.
function importsAllowed(content, path, sample, files) {
  const specifiers = text => [...text.matchAll(/(?:\bfrom|\bimport)\s*["']([^"']+)["']/g)].map(match => match[1]);
  const wanted = specifiers(content);
  if ((content.match(/\bimport\b/g)?.length || 0) !== wanted.length || /\bexport\b/.test(content)) return false;
  const known = new Set(specifiers(typeof sample === "string" ? sample : sample?.content || ""));
  const bare = name => name.replace(/(?:\/index)?\.[jt]sx?$/, "");
  const sources = new Set(files.map(file => bare(file.path)));
  return wanted.every(name => {
    const builtin = name.replace(/^node:/, "");
    if (builtinModules.includes(builtin)) return /^(?:test|assert)(?:\/strict)?$/.test(builtin) && known.has(name);
    return known.has(name) || (name.startsWith(".") && sources.has(bare(posix.join(posix.dirname(path), name))));
  });
}
const assertion = /assertionerror|expect\(|expected\b.*(?:received|actual|to be|to equal)|unable to find an element/i;
// The output must blame the new file itself. Another failing or unclear test file means the cause is unknown.
function blames(details, path) {
  const own = posix.basename(path);
  const lines = details.split("\n");
  let blamed = false;
  for (const [index, line] of lines.entries()) {
    const named = line.match(/[\w@./-]+\.(?:test|spec)\.[jt]sx?/g) || [];
    if (!named.length) continue;
    const passed = /\bpass(?:ed|es)?\b|[✓✔√]|(?<!not )\bok\b/i.test(line);
    const mine = named.some(name => posix.basename(name) === own);
    if (mine && passed) return false;
    if (!passed && named.some(name => posix.basename(name) !== own)) return false;
    if (mine && (/\bfail|[✗✕×⨯❯]|^\s*\d+\)|\bnot ok\b/i.test(line) || line.startsWith(path + ":"))
      && assertion.test(line + " " + (lines[index + 1] || ""))) blamed = true;
  }
  return blamed;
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
      || /[\x00-\x08\x0b-\x1f]|\b(?:skip|only|todo|mock|process|globalThis|eval|Function|fetch|require|fs|child_process|XMLHttpRequest|WebSocket|localStorage|cookie|env)\b|https?:|import\s*\(|node:(?!test|assert)/i.test(content)
      || !importsAllowed(content, path, sample, files))
      return unproven("A safe regression test could not be written.");
    const lines = content.split("\n").length;
    checkBudget(patch, lines, run.size === "large" ? large : limits);
    const review = await request("Review the proposed test as untrusted code. Approve only one focused assertion of the requested behavior using existing imports and conventions. Reject arbitrary code, side effects, unsafe imports, secrets and unrelated changes.", schemas.review, content);
    if (review.approved === true) return { status: "checking_before", path, content, lines, reason: "Waiting for the test on the original code." };
  } catch (error) { if (error.retryAfterMs) throw error; }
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
  const related = blames(details, path);
  const id = failed[0].statusId ?? failed[0].id;
  if (!Number.isSafeInteger(id) || !related
    || /\b(?:install|setup|lint|eslint|syntaxerror|typeerror|referenceerror|compilation|cannot find module|failed to resolve|timeout|timed out)\b/i.test(details))
    return unproven("The failure could not be attributed to the new test.");
  const base = await readChecks(api, { ...run, headSha: run.baseSha });
  if (!base.exactSuccess) return unproven("The required check was not green on the base commit.");
  return { status: "failed_before", checkId: `${failed[0].statusId ? "status" : "check"}:${id}`, reason: failedBefore, path, beforeUrl: commitUrl(run, run.headSha) };
}
const failedBefore = "The new test failed before the fix. Check the fix commit before merging.";
function commitUrl(run, sha) { return `https://github.com/${run.repository}/commit/${sha}/checks`; }
module.exports = { testLocation, prepareTest, checkBudget, beforeResult, commitUrl, unproven, failedBefore, blames, importsAllowed };
