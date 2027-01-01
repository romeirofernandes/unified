const { randomUUID } = require("node:crypto");
const Project = require("../models/Project");
const Delivery = require("../models/WebhookDelivery");
const { redact, mainMessage } = require("./feedback-item");
const { decrypt } = require("./secret-storage");
const { postWebhook } = require("./webhook-http");

const events = ["feedback.created", "feedback.answered", "feedback.reopened", "feedback.confirmed"];

async function enqueue(project, rows, type, session, test = false) {
  const hook = project.notifications?.webhook;
  if (!test && !(hook?.enabled && hook.events.includes(type))) return;
  const base = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
  const deliveries = rows.map(row => {
    const id = randomUUID();
    const answers = row.formAnswers instanceof Map ? Object.fromEntries(row.formAnswers) : row.formAnswers;
    const event = {
      id, type, createdAt: new Date().toISOString(),
      project: { id: String(project._id), name: redact(project.name) },
      feedback: {
        id: String(row._id), text: test ? "Test feedback" : mainMessage(project.fields, answers || {}),
        outcome: row.outcome?.state || null,
        url: `${base}/dashboard/inbox?project=${project._id}&state=${row.outcome?.state || "open"}&response=${row._id}`,
      },
    };
    return { _id: id, projectId: project._id, connection: hook.connection, event };
  });
  if (deliveries.length) await Delivery.insertMany(deliveries, { session });
}

// Fence concurrent edits, disconnects and resets on the same project as submissions.
async function withWebhook(project, type, change) {
  if (!project.notifications?.webhook?.enabled) return change();
  return Project.db.transaction(async session => {
    const current = await Project.findOneAndUpdate({ _id: project._id }, { $inc: { writeVersion: 1 } }, { session }).lean();
    const result = await change(session);
    if (current && result) await enqueue(current, result.rows || [result], type, session);
    return result;
  });
}

async function processWebhook(now = new Date(), send = postWebhook) {
  const lockToken = randomUUID();
  const row = await Delivery.findOneAndUpdate({
    nextRunAt: { $lte: now }, attempts: { $lt: 6 }, expiresAt: { $gt: now },
  }, { $set: { lockToken, nextRunAt: new Date(+now + 60000) }, $inc: { attempts: 1 } },
  { sort: { nextRunAt: 1 }, returnDocument: "after" }).lean();
  if (!row) return false;
  const owner = { _id: row._id, lockToken };
  const filter = { _id: row.projectId, "notifications.webhook.connection": row.connection };
  const project = await Project.findOne(filter).select("+webhookUrlEncrypted +webhookSecretEncrypted").lean();
  if (!project || !await Delivery.exists(owner)) {
    await Delivery.deleteOne(owner);
    return true;
  }
  let status = null;
  try {
    status = await send(decrypt(project.webhookUrlEncrypted), decrypt(project.webhookSecretEncrypted), row.event);
  } catch { /* Never persist provider errors, URLs or response content. */ }
  const ok = status >= 200 && status < 300;
  const nextRunAt = ok || row.attempts >= 6 ? null : new Date(+now + 60000 * 2 ** (row.attempts - 1));
  const done = await Delivery.updateOne(owner, { $set: { nextRunAt }, $unset: { lockToken: 1 } });
  if (done.matchedCount) await Project.updateOne(filter, { $set: {
    "notifications.webhook.lastStatus": status,
    "notifications.webhook.error": ok ? "" : status ? `HTTP ${status}` : "Could not reach the webhook.",
    ...(ok && { "notifications.webhook.lastDeliveredAt": now }),
  } });
  return true;
}

function startWebhookWorker() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      for (let i = 0; i < 30; i++) {
        if (!await processWebhook()) break;
      }
    } catch { console.error("Webhook scan failed."); }
    finally { running = false; }
  };
  const timer = setInterval(tick, 5000);
  timer.unref();
  void tick();
}

module.exports = { events, enqueue, withWebhook, processWebhook, startWebhookWorker };
