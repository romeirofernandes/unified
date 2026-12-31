const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const { deliverOnce, hasDeliveryAttempt } = require("./deliver-once");
const { emailReady, emailTransport, emailFrom, sendSmtp } = require("./email-transport");
const { createHash } = require("node:crypto");

function validateSubscription(value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || value.length > 254 || /[\x00-\x1f\x7f,;:"()\\]/.test(value) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.trim())) throw Object.assign(new Error("Enter a valid email for shipping updates, or leave it blank."), { status: 400 });
  return value.trim().toLowerCase();
}
async function sendUpdate({ recipient, project, issue, note, batchId }, request = fetch) {
  if (!emailReady()) throw Object.assign(new Error("Email delivery is not configured."), { deliveryRejected: true });
  recipient = validateSubscription(recipient);
  const name = project.name.replace(/[\x00-\x1f\x7f\u2028\u2029]/g, " ").slice(0, 120);
  const subject = `${name} · your request shipped`;
  const update = issue ? `We’ve shipped: ${issue.title}` : `We’ve fixed the issue you reported.${note ? `\n\n${note}` : ""}`;
  const text = `Thanks for your feedback on ${name}.\n\n${update}\n\nYou’re receiving this update because you asked to be notified when your request ships.`;
  if (emailTransport() === "smtp") return sendSmtp({ recipient, subject, text, batchId });
  const response = await request("https://api.resend.com/emails", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Idempotency-Key": createHash("sha256").update(batchId).digest("hex") }, body: JSON.stringify({ from: emailFrom(), to: [recipient], subject, text }), signal: AbortSignal.timeout(20000), redirect: "error" });
  if (!response.ok) throw Object.assign(new Error("Shipping update delivery failed."), { deliveryRejected: response.status < 500 });
}
function canReply(project, response) {
  if (!project.shippingUpdatesEnabled) return false;
  try { return emailReady() && !!validateSubscription(response.subscriptionEmail); }
  catch { return false; }
}

// A fixed reply covers the entire response, including links added by a
// concurrent summary. Automatic deliveries still reserve individual issues.
function workerEligibility(issueId) {
  return {
    $or: [
      { "outcome.state": null, outcomeNotify: { $exists: false } },
      { "outcome.state": "fixed", outcomeNotify: true },
    ],
    shippingClaims: { $nin: ["fixed", String(issueId)] },
    shippedIssueIds: { $ne: issueId },
  };
}

async function ship(project, response, issues, send, manual) {
  const filter = { _id: response._id, projectId: project._id };
  const ids = issues.map(issue => issue._id);
  // Reconciliation can update feedback links after the project snapshot.
  if (manual) ids.push(...(response.issueIds || []));
  const workerBatch = id => `shipped:${project._id}:${id}:${response._id}`;
  // Older workers could record an uncertain delivery without setting shippedIssueIds.
  if (manual && ids.length && await hasDeliveryAttempt(ids.map(workerBatch))) return "skipped";
  const claim = manual ? "fixed" : String(ids[0]);
  const eligible = manual ? {
    "outcome.state": "fixed", outcomeNotify: true, "outcome.decidedAt": response.outcome.decidedAt,
    "shippingClaims.0": { $exists: false }, "shippedIssueIds.0": { $exists: false },
  } : workerEligibility(ids[0]);
  const reserved = await Feedback.updateOne({ ...filter, ...eligible }, { $addToSet: { shippingClaims: claim } });
  if (!reserved.modifiedCount) return "skipped";
  const batchId = manual ? `fixed:${project._id}:${response._id}` : workerBatch(ids[0]);
  let attempted = false;
  try {
    await deliverOnce({
      recipient: response.subscriptionEmail, project, batchId,
      ...(manual ? { note: response.outcome.note } : { issue: issues[0] }),
    }, input => {
      attempted = true;
      return send(input);
    });
  } catch (error) {
    // A ledger write can fail before the provider is reached. Keep claims
    // for ambiguous sends, including a prior attempt reported by deliverOnce.
    if (error.deliveryRejected || (!attempted && !error.deliveryUncertain)) {
      await Feedback.updateOne(filter, { $pull: { shippingClaims: claim } });
    }
    throw error;
  }
  if (ids.length) await Feedback.updateOne(filter, {
    $addToSet: { shippedIssueIds: { $each: ids } },
    ...(!manual && { $pull: { shippingClaims: claim } }),
  });
  if (manual) {
    response.outcome.notifiedAt = new Date();
    await Feedback.updateOne({ ...filter, "outcome.state": "fixed", "outcome.decidedAt": response.outcome.decidedAt },
      { $set: { "outcome.notifiedAt": response.outcome.notifiedAt } });
  }
  return "sent";
}

async function notifyFixed(project, response, issues, send = sendUpdate) {
  if (response.outcome?.state !== "fixed" || !canReply(project, response)) return "skipped";
  try { return await ship(project, response, issues, send, true); }
  catch { return "failed"; }
}

async function processShippedUpdates(project, send = sendUpdate) {
  if (!project.shippingUpdatesEnabled) return;
  for (const issue of project.workbenchIssues || []) {
    if (issue.deleted || issue.status !== "done" || !issue.responseIds?.length) continue;
    const responses = await Feedback.find({ projectId: project._id, _id: { $in: issue.responseIds }, subscriptionEmail: { $exists: true }, ...workerEligibility(issue._id) }).select("_id +subscriptionEmail");
    for (const response of responses) {
      try {
        if (validateSubscription(response.subscriptionEmail)) await ship(project, response, [issue], send, false);
      } catch { console.error("Shipping update could not be delivered."); }
    }
  }
}
let running = false;
function startShippingWorker() {
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const projects = Project.find({ shippingUpdatesEnabled: true, workbenchIssues: { $elemMatch: { status: "done", deleted: false, "responseIds.0": { $exists: true } } } }).select("name shippingUpdatesEnabled +workbenchIssues").cursor();
      for await (const project of projects) await processShippedUpdates(project);
    } catch { console.error("Shipping update scan failed."); }
    finally { running = false; }
  };
  const timer = setInterval(tick, 60000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
module.exports = { workerEligibility, canReply, notifyFixed, validateSubscription, sendUpdate, processShippedUpdates, startShippingWorker };
