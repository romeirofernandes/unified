import test from "node:test";
import assert from "node:assert/strict";
import { latestTry, liveLine, spent, stageStory, stageTime } from "../src/lib/run-story.js";

let clock = 0;
const event = (stage, message, more = {}) => ({ at: new Date((clock += 1000)).toISOString(), status: "generating", stage, message, ...more });
const read = (path) => [event("scope", `Reading ${path} from GitHub at its saved blob hash.`, { operation: `read:${path}`, tool: "read", label: "Read source", target: path, state: "running" }), event("scope", `Read ${path} · 10 bytes · abc.`, { operation: `read:${path}`, tool: "read", label: "Read source", target: path, state: "complete" })];
const ai = (stage, label, id, ms) => [event(stage, "AI request started · model · 9 input characters", { operation: id, tool: "ai", label, state: "running" }), event(stage, "AI response received in 1.0s.", { operation: id, tool: "ai", label, state: "complete", durationMs: ms })];
const scope = { id: "scope", state: "complete" };
const patch = { id: "patch", state: "complete" };

test("a long log becomes a few rows that say what was done", () => {
  const events = [event("scope", "Reading the repository’s base commit and source tree."), event("scope", "Searched inside 90 files for the words in this issue."), ...read("src/a.js"), ...read("src/b.js"), ...ai("scope", "Select files", "1", 1000), ...ai("scope", "Assess scope", "2", 2000),
    event("scope", "Searched the source for DotSelect, useTheme.", { tool: "read", label: "Search source", state: "complete" }), event("scope", "Added src/c.js."), ...read("src/c.js"), ...ai("scope", "Assess scope", "3", 4000)];
  const rows = stageStory({ events }, scope);
  assert.deepEqual(rows.map((row) => row.label), ["Looked through your repository", "Read 3 files", "Searched your code", "Worked out a plan"]);
  assert.equal(rows[3].ms, 6000);
  assert.deepEqual(rows[2].terms, ["DotSelect", "useTheme"]);
});

test("work inside a step is counted on that step, and corrections keep their reason", () => {
  const step = (index, message, state) => event("patch", message, { operation: `step:${index}`, tool: "edit", label: `Step ${index + 1} of 2`, state });
  const events = [step(0, "Step 1 of 2 · Save the filter", "running"), ...ai("patch", "Generate patch", "1", 2000), event("patch", "Attempt 1 was turned down. The old text was not found. Correcting it.", { tool: "edit", label: "Correct edits", state: "complete" }), ...ai("patch", "Generate patch", "2", 3000), step(0, "Step 1 of 2 reviewed.", "complete"), step(1, "Step 2 of 2 · Read it back", "running")];
  const rows = stageStory({ events }, { ...patch, state: "active" });
  assert.deepEqual(rows.map((row) => [row.label, row.state]), [["Save the filter", "complete"], ["Read it back", "running"]]);
  assert.equal(rows[0].ms, 5000);
  assert.deepEqual(rows[0].notes, ["The old text was not found."]);
});

test("only the latest try is shown, and earlier ones keep why they stopped", () => {
  const events = [...read("src/old.js"), event("patch", "It broke.", { status: "failed" }), event("scope", "Retry requested. Checking the latest source before preparing a fix."), ...read("src/new.js")];
  const { run, earlier } = latestTry({ events });
  assert.deepEqual(stageStory(run, scope).map((row) => row.files), [["src/new.js"]]);
  assert.deepEqual(earlier.map((item) => item.reason), ["It broke."]);
  // Resuming a saved plan keeps what was read for it.
  const resumed = latestTry({ events: [...read("src/old.js"), ...ai("patch", "Generate patch", "1", 1000), event("patch", "It broke.", { status: "failed" }), event("patch", "Retry requested. Resuming the saved plan.")] });
  assert.equal(stageStory(resumed.run, scope).length, 1);
  assert.equal(stageStory(resumed.run, patch).length, 0);
});

test("the live line is plain words, never the raw log", () => {
  const active = { id: "scope", state: "active" };
  assert.equal(liveLine({ status: "assessing", events: read("src/Button.jsx").slice(0, 1) }, active).text, "Reading Button.jsx");
  assert.equal(liveLine({ status: "assessing", events: ai("scope", "Assess scope", "1").slice(0, 1) }, active).text, "Working out a plan");
  assert.equal(liveLine({ status: "generating", steps: [{ status: "complete" }, { status: "working" }], events: ai("patch", "Review patch", "1").slice(0, 1) }, { id: "patch", state: "active" }).text, "Checking the change, step 2 of 2");
  assert.match(liveLine({ status: "generating", events: [event("patch", "Waiting 12s for the request limit.")] }, { id: "patch", state: "active" }).text, /limit to reset/);
  assert.match(liveLine({ status: "queued", events: [] }, active).text, /^In line/);
});

test("times read like a person would say them", () => {
  assert.deepEqual([400, 42000, 125000, NaN].map(spent), ["", "42s", "2m 5s", ""]);
  assert.equal(stageTime({ events: [{ stage: "scope", at: "2026-11-09T10:00:00Z" }, { stage: "scope", at: "2026-11-09T10:01:10Z" }] }, "scope"), "1m 10s");
});
