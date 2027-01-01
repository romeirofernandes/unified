import test from "node:test";
import assert from "node:assert/strict";
import { currentStage, pipelineStates } from "../src/lib/fix-pipeline.js";
import { groupRuns, runLabels } from "../src/lib/pull-request-status.js";
test("pipeline failures attach to the actual failed step and keep later steps waiting", () => {
  const states = pipelineStates({ status: "failed", failedStage: "pr", message: "GitHub denied branch creation.", assessment: { reason: "Small copy change" } });
  assert.equal(states[0].state, "complete"); assert.equal(states[2].state, "failed");
  assert.match(states[2].detail, /denied/); assert.equal(states[3].state, "waiting");
  assert.equal(pipelineStates({ status: "not_suitable", message: "Needs backend work" })[0].state, "failed");
});
test("shipping and notification completion are separate stages", () => {
  let states = pipelineStates({ status: "merged", message: "Release the fix first" });
  assert.equal(states[3].state, "complete"); assert.equal(states[4].state, "active"); assert.equal(states[5].state, "waiting");
  states = pipelineStates({ status: "shipped", notification: { status: "failed", message: "Some emails were rejected" } });
  assert.equal(states[4].state, "complete"); assert.equal(states[5].state, "failed"); assert.match(states[5].detail, /rejected/);
  assert.equal(pipelineStates({ status: "shipped", notification: { status: "disabled" } })[5].state, "skipped");
});
test("the current stage is the failed one, then the active one, then the last one finished", () => {
  const at = (run) => currentStage(pipelineStates(run)).id;
  assert.equal(at({ status: "failed", failedStage: "patch" }), "patch");
  assert.equal(at({ status: "awaiting_checks" }), "review");
  assert.equal(at({ status: "eligible" }), "scope");
  assert.equal(at({ status: "shipped", notification: { status: "sent" } }), "notify");
  assert.equal(at({ status: "shipped", notification: { status: "disabled" } }), "ship");
});
test("runs are grouped by who has to act, and every status has a place", () => {
  const runs = Object.keys(runLabels).map((status) => ({ status }));
  const groups = Object.fromEntries(groupRuns(runs).map((group) => [group.id, group.runs.map((run) => run.status)]));
  assert.deepEqual(groups.yours, ["eligible", "checks_passed", "ready_for_review", "needs_attention", "merged", "failed"]);
  assert.deepEqual(groups.finished, ["not_suitable", "closed", "shipped", "cancelled"]);
  assert.equal(Object.values(groups).flat().length, runs.length);
  assert.deepEqual(groupRuns([]), []);
});
