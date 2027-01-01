const { randomBytes, randomUUID } = require("node:crypto");
const { Types } = require("mongoose");
const Project = require("../models/Project");
const Delivery = require("../models/WebhookDelivery");
const { accessFilter } = require("../services/project-access");
const { encrypt } = require("../services/secret-storage");
const { destination } = require("../services/webhook-http");
const { events, enqueue } = require("../services/webhook-worker");

const secret = () => randomBytes(32).toString("base64url");
const missing = res => res.status(404).json({ message: "Project not found." });
const invalid = (res, message) => res.status(400).json({ message });
const limited = res => res.status(429).json({ message: "Wait a minute before sending another test." });
const unique = (list, allowed) => Array.isArray(list) && new Set(list).size === list.length && list.every(item => allowed.includes(item));
const connections = "+slackWebhookEncrypted +slackBotTokenEncrypted +discordWebhookEncrypted";

function own(handler) {
  return async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      if (!/^[a-f\d]{24}$/i.test(req.params.id)) return missing(res);
      const filter = accessFilter(req.user.id, req.params.id, "own");
      const project = await Project.findOne(filter).select(connections).lean();
      if (!project) return missing(res);
      return await handler(req, res, filter, project);
    } catch { res.status(500).json({ message: "Could not process integration." }); }
  };
}

function claimTest(filter, channel, session) {
  const key = `notifications.${channel}.testAfter`;
  return Project.findOneAndUpdate({ ...filter, $or: [{ [key]: null }, { [key]: { $lte: new Date() } }] },
    { $set: { [key]: new Date(Date.now() + 60000) } }, { new: true, session }).select(connections).lean();
}

module.exports = function outbound(router, publicSettings) {
  router.put("/:id/webhook", own(async (req, res, filter, project) => {
    const { enabled, url, events: selected, disconnect = false } = req.body || {};
    if (typeof disconnect !== "boolean" || (!disconnect && (typeof enabled !== "boolean" || !unique(selected, events) || (enabled && !selected.length)))) {
      return invalid(res, "Choose which webhook events to send.");
    }
    let host;
    if (!disconnect && url !== undefined && url !== "") {
      try { host = (await destination(url)).url.hostname; }
      catch { return invalid(res, "Use a public HTTPS address on port 443."); }
    }
    const previous = project.notifications?.webhook;
    if (!disconnect && !host && !previous?.connection) return invalid(res, "Add a webhook URL first.");
    const set = {}, unset = {};
    let webhookSecret;
    if (disconnect) {
      Object.assign(unset, { webhookUrlEncrypted: 1, webhookSecretEncrypted: 1, "notifications.webhook": 1 });
    } else {
      set["notifications.webhook.enabled"] = enabled;
      set["notifications.webhook.events"] = selected;
      set["notifications.webhook.error"] = "";
      if (host) {
        set.webhookUrlEncrypted = encrypt(url);
        set["notifications.webhook.host"] = host;
        set["notifications.webhook.connection"] = randomUUID();
        set["notifications.webhook.lastStatus"] = null;
        set["notifications.webhook.lastDeliveredAt"] = null;
        if (!previous?.connection) set.webhookSecretEncrypted = encrypt(webhookSecret = secret());
      }
    }
    const updated = await Project.db.transaction(async session => {
      const current = await Project.findOneAndUpdate({ ...filter, "notifications.webhook.connection": previous?.connection || null },
        { $set: set, $unset: unset }, { session, new: true }).select(connections).lean();
      if (current) await Delivery.deleteMany({ projectId: current._id,
        ...(!disconnect && !host && enabled && { "event.type": { $nin: selected } }),
      }, { session });
      return current;
    });
    if (!updated) return missing(res);
    res.json({ ...publicSettings(updated, req.user.email), webhookSecret });
  }));

  router.post("/:id/webhook/secret", own(async (req, res, filter) => {
    const webhookSecret = secret();
    const updated = await Project.updateOne({ ...filter, webhookUrlEncrypted: { $exists: true } },
      { $set: { webhookSecretEncrypted: encrypt(webhookSecret) } });
    if (!updated.matchedCount) return invalid(res, "Connect a webhook first.");
    res.json({ webhookSecret });
  }));

  router.post("/:id/webhook/test", own(async (req, res, filter, project) => {
    const connection = project.notifications?.webhook?.connection;
    if (!connection) return invalid(res, "Connect a webhook first.");
    const queued = await Project.db.transaction(async session => {
      const current = await claimTest({ ...filter, "notifications.webhook.connection": connection }, "webhook", session);
      if (!current) return false;
      await enqueue(current, [{ _id: new Types.ObjectId() }], "feedback.created", session, true);
      return true;
    });
    if (!queued) return limited(res);
    res.json({ message: "Test webhook queued." });
  }));
};
