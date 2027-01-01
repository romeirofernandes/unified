const { randomUUID } = require("node:crypto");
const Project = require("../models/Project");
const User = require("../models/User");
const { deliverOnce } = require("./deliver-once");
const { deliverDigest } = require("./digest-delivery");
const { redact } = require("./feedback-item");
const { weeklyRecap, nextRecap, recapSummary, week } = require("./weekly-recap");

async function sendRecap(project, data, send = deliverDigest, lease = null) {
  const channels = project.notifications.recap.channels;
  const summary = recapSummary(data);
  const results = await Promise.allSettled(channels.map(async channel => {
    let recipient;
    if (channel === "email") {
      const user = await User.findOne({ _id: project.userId, deleting: { $ne: true } }).select("email").lean();
      if (!user?.email) throw new Error("Owner unavailable.");
      recipient = user.email;
    }
    const input = {
      project: { ...project, name: redact(project.name) }, channel, summary, recipient, count: data.received,
      recap: true, test: !lease, batchId: lease ? `recap:${project._id}:${channel}:${data.to.toISOString()}` : randomUUID(),
    };
    if (!lease) return send(input);
    if (!await Project.exists({ ...lease, "notifications.recap.channels": channel })) return;
    return deliverOnce(input, send);
  }));
  return channels.filter((channel, i) => results[i].status === "rejected");
}

async function processRecap(id, now = new Date(), send = deliverDigest) {
  const token = randomUUID();
  const project = await Project.findOneAndUpdate({
    _id: id, "notifications.recap.enabled": true, "notifications.recap.nextRunAt": { $lte: now },
    $or: [{ "notifications.recap.lockUntil": null }, { "notifications.recap.lockUntil": { $lte: now } }],
  }, { $set: { "notifications.recap.lockToken": token, "notifications.recap.lockUntil": new Date(+now + 120000) } },
  { returnDocument: "after" }).select("+slackWebhookEncrypted +slackBotTokenEncrypted +discordWebhookEncrypted").lean();
  if (!project) return;
  const lease = { _id: id, "notifications.recap.lockToken": token };
  const state = project.notifications.recap;
  const next = nextRecap(state.day, now);
  const to = new Date(+next - week);
  const set = {}, unset = { "notifications.recap.lockToken": 1, "notifications.recap.lockUntil": 1 };
  let error = "";
  try {
    const data = +state.pending?.to === +to ? state.pending : await weeklyRecap(project, to);
    if (data.received || data.waiting || Object.values(data.answered).some(Boolean)) {
      await Project.updateOne(lease, { $set: { "notifications.recap.pending": data } });
      const failed = await sendRecap(project, data, send, lease);
      if (failed.length) error = `Could not confirm delivery to ${failed.join(", ")}.`;
      if (failed.length < state.channels.length) set["notifications.recap.lastSentAt"] = state.lastSentAt >= to ? state.lastSentAt : now;
    }
  } catch { error = "Could not prepare the weekly recap."; }
  if (!error) unset["notifications.recap.pending"] = 1;
  set["notifications.recap.error"] = error;
  set["notifications.recap.nextRunAt"] = error ? new Date(Math.min(+next, +now + 900000)) : next;
  await Project.updateOne(lease, { $set: set, $unset: unset });
}

function startRecapWorker() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const projects = await Project.find({ "notifications.recap.enabled": true, "notifications.recap.nextRunAt": { $lte: new Date() } })
        .select("_id").sort({ "notifications.recap.nextRunAt": 1 }).limit(20).lean();
      for (const project of projects) await processRecap(project._id);
    } catch { console.error("Weekly recap scan failed."); }
    finally { running = false; }
  };
  const timer = setInterval(tick, 60000);
  timer.unref();
  void tick();
}

module.exports = { processRecap, sendRecap, startRecapWorker };
