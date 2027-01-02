export const runLabels = {
  queued: "Waiting to start", assessing: "Reading your code", eligible: "Ready to try", not_suitable: "Needs a human",
  queued_fix: "Writing the fix", generating: "Writing the fix", publishing: "Opening the draft", awaiting_checks: "Waiting for CI",
  checks_passed: "Ready for your review", ready_for_review: "Ready for your review", needs_attention: "Needs attention", merged: "Merged, not shipped yet", closed: "Closed without merging", shipped: "Shipped", failed: "Stopped early", cancelled: "Cancelled",
};
export const activeStatuses = ["queued", "assessing", "queued_fix", "generating", "publishing"];
export const watchedStatuses = ["awaiting_checks", "checks_passed", "ready_for_review", "needs_attention"];
// Nothing for a person to do yet.
export const workingStatuses = [...activeStatuses, "awaiting_checks"];
export const cancellableStatuses = ["queued", "assessing", "eligible", "queued_fix", "generating"];
const finishedStatuses = ["not_suitable", "closed", "shipped", "cancelled"];

/** A run that only needs one decision from the team before it can go on. */
export const hasQuestion = (run) => run.status === "not_suitable" && !!run.assessment?.question;
export const labelFor = (run) => hasQuestion(run) ? "Has a question" : runLabels[run.status] || run.status;
const groupOf = (run) => groupOfStatus(hasQuestion(run) ? "eligible" : run.status);
const groupOfStatus = (status) => workingStatuses.includes(status) ? "working" : finishedStatuses.includes(status) ? "finished" : "yours";

const sameIssue = (a, b) => (a.issueId && a.issueId === b.issueId) || (a.issue?.title && a.issue.title === b.issue?.title);
/** A stopped run needs nobody once its issue has shipped or has a newer run that got further. */
export const isReplaced = (run, runs = []) => run.status === "failed" && !run.branch && runs.some((other) => other !== run && sameIssue(other, run)
  && (other.status === "shipped" || (new Date(other.createdAt) > new Date(run.createdAt) && !["failed", "cancelled", "not_suitable"].includes(other.status))));
export const replacedLabel = "Replaced by another run";

/** Runs in the order they matter: what needs a person, what is moving, then the rest. */
export function groupRuns(runs = []) {
  return [["yours", "Needs you"], ["working", "In progress"], ["finished", "Finished"]]
    .map(([id, label]) => ({ id, label, runs: runs.filter((run) => (isReplaced(run, runs) ? "finished" : groupOf(run)) === id) }))
    .filter((group) => group.runs.length);
}
