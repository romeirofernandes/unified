const Feedback = require("../models/Feedback");
const Project = require("../models/Project");
const User = require("../models/User");
const { deliverOnce, hasDeliveryAttempt } = require("./deliver-once");
const { emailReady } = require("./email-transport");
const { sendText } = require("./feedback-subscriptions");
const { redact } = require("./feedback-item");

const hour = 3600000;

async function remind({ projectId, dueAt }, today, send) {
  const overdue = dueAt < today;
  const batchId = `promise:${projectId}:${dueAt.toISOString()}:${overdue ? "overdue" : "soon"}`;
  if (await hasDeliveryAttempt([batchId])) return;
  const project = await Project.findById(projectId).select("userId name").lean();
  if (!project) return;
  const owner = await User.findOne({ _id: project.userId, deleting: { $ne: true } }).select("email").lean();
  if (!owner?.email) return;
  const count = await Feedback.countDocuments({ projectId, "outcome.state": "planned", "outcome.dueAt": dueAt });
  if (!count) return;
  const name = redact(project.name.replace(/[\x00-\x1f\x7f\u2028\u2029]/g, " ").slice(0, 120));
  const subject = `${name} · ${count} planned ${count === 1 ? "answer" : "answers"} ${overdue ? "overdue" : "due soon"}`;
  const base = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
  const text = `${subject}\n\n${base}/dashboard/answers?project=${projectId}&filter=overdue`;
  await deliverOnce({ recipient: owner.email, subject, text, batchId }, send);
}

async function runPromises(now = new Date(), send = sendText) {
  if (!emailReady()) return;
  // A date-only promise remains due through the end of its UTC day.
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const dates = Feedback.aggregate([
    { $match: { "outcome.state": "planned", "outcome.dueAt": { $lt: new Date(+today + 72 * hour) } } },
    { $group: { _id: { projectId: "$projectId", dueAt: "$outcome.dueAt" } } },
  ]).cursor();
  for await (const { _id } of dates) {
    try { await remind(_id, today, send); }
    catch { console.error("Could not deliver a planned answer reminder."); }
  }
}

function startPromiseWorker() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await runPromises(); }
    catch { console.error("Planned answer scan failed."); }
    finally { running = false; }
  };
  const timer = setInterval(tick, hour);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}

module.exports = { runPromises, startPromiseWorker };
