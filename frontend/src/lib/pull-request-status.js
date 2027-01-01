export const runLabels = {
  queued: "Waiting to start", assessing: "Reading your code", eligible: "Ready to try", not_suitable: "Needs a human",
  queued_fix: "About to start", generating: "Writing the fix", publishing: "Opening the draft", awaiting_checks: "Waiting for CI",
  checks_passed: "Ready for your review", ready_for_review: "Ready for your review", needs_attention: "Needs attention", merged: "Merged, not shipped yet", closed: "Closed without merging", shipped: "Shipped", failed: "Stopped early", cancelled: "Cancelled",
};
export const activeStatuses = ["queued", "assessing", "queued_fix", "generating", "publishing"];
export const watchedStatuses = ["awaiting_checks", "checks_passed", "ready_for_review", "needs_attention"];
// Nothing for a person to do yet.
export const workingStatuses = [...activeStatuses, "awaiting_checks"];
export const cancellableStatuses = ["queued", "assessing", "eligible", "queued_fix", "generating"];
const finishedStatuses = ["not_suitable", "closed", "shipped", "cancelled"];

const groupOf = (status) => workingStatuses.includes(status) ? "working" : finishedStatuses.includes(status) ? "finished" : "yours";

/** Runs in the order they matter: what needs a person, what is moving, then the rest. */
export function groupRuns(runs = []) {
  return [["yours", "Needs you"], ["working", "In progress"], ["finished", "Finished"]]
    .map(([id, label]) => ({ id, label, runs: runs.filter((run) => groupOf(run.status) === id) }))
    .filter((group) => group.runs.length);
}
