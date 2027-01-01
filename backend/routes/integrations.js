const { accessFilter, roleOf } = require("../services/project-access");
const { listChannels, selectedChannel } = require("../services/slack-client");
const express = require("express");
const { randomUUID } = require("node:crypto");
const Project = require("../models/Project");
const { encrypt, decrypt } = require("../services/secret-storage");
const { validateSlackWebhook, validateDiscordWebhook, deliverDigest } = require("../services/digest-delivery");
const { intervalMs } = require("../services/digest-worker");
const router = express.Router();
const { emailReady } = require("../services/email-transport");
const slackOAuth = require("../services/slack-oauth");
function publicSettings(project, email) {
  const channels = {};
  for (const channel of ["slack", "email", "discord"]) {
    const state = project.notifications?.[channel] || {};
    channels[channel] = Object.fromEntries(["enabled", "cadence", "nextRunAt", "lastSentAt", "lastCheckedAt", "lastCount", "error"].map((key) => [key, state[key]]));
  }
  channels.discord = { enabled: false, cadence: "daily", nextRunAt: null, lastSentAt: null, lastCheckedAt: null, lastCount: 0, error: "",
    ...Object.fromEntries(Object.entries(channels.discord).filter(([, value]) => value !== undefined)) };
  const weekly = project.notifications?.recap || {};
  const recap = {
    enabled: !!weekly.enabled, day: weekly.day ?? 1, channels: weekly.channels ?? ["email"],
    nextRunAt: weekly.nextRunAt || null, lastSentAt: weekly.lastSentAt || null, error: weekly.error || "",
  };
  const hook = project.notifications?.webhook || {};
  const webhook = {
    enabled: !!hook.enabled, host: hook.host || "", events: hook.events || [],
    lastDeliveredAt: hook.lastDeliveredAt || null, lastStatus: hook.lastStatus ?? null, error: hook.error || "",
  };
  return { ...channels, recap, discordConnected: !!project.discordWebhookEncrypted, webhook, webhookConnected: !!hook.connection, slackConnected: !!(project.slackWebhookEncrypted || project.slackBotTokenEncrypted), slackCanChooseChannel: !!project.slackBotTokenEncrypted, slackChannelId: project.slackChannelId, slackInstallReady: slackOAuth.configured(), slackWorkspace: project.slackWorkspace, slackChannel: project.slackChannel, emailReady: emailReady(), emailAddress: email };
}
router.get("/:id", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const project = await Project.findOne(accessFilter(req.user.id, req.params.id)).select("+slackWebhookEncrypted +slackBotTokenEncrypted +discordWebhookEncrypted").lean();
    if (!project) return res.status(404).json({ message: "Project not found" });
    const settings = publicSettings(project, req.user.email);
    if (roleOf(project, req.user.id) !== "owner") return res.json({
      slackConnected: settings.slackConnected, slack: { enabled: settings.slack.enabled }, email: { enabled: settings.email.enabled }, discord: { enabled: settings.discord.enabled },
    });
    res.json(settings);
  } catch { res.status(500).json({ message: "Could not load integrations." }); }
});
router.get("/:id/slack/channels", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const project = await Project.findOne(accessFilter(req.user.id, req.params.id, "own")).select("+slackBotTokenEncrypted").lean();
    if (!project) return res.status(404).json({ message: "Project not found" });
    if (!project.slackBotTokenEncrypted) return res.status(409).json({ message: "Reconnect Slack to grant channel access." });
    const cursor = req.query.cursor || "";
    if (typeof cursor !== "string" || cursor.length > 2000) return res.status(400).json({ message: "Invalid channel page." });
    res.json(await listChannels(decrypt(project.slackBotTokenEncrypted), cursor));
  } catch (error) { res.status(error.status || 502).json({ message: error.status ? error.message : "Could not load Slack channels." }); }
});
router.post("/:id/slack/install", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    if (!slackOAuth.configured()) {
      if (!await Project.exists(accessFilter(req.user.id, req.params.id, "own"))) return res.status(404).json({ message: "Project not found" });
      return res.status(503).json({ message: "Slack installation is not configured on the server yet." });
    }
    const { state, url } = slackOAuth.authorization();
    const project = await Project.findOneAndUpdate(accessFilter(req.user.id, req.params.id, "own"), { $set: { slackOAuthStateHash: slackOAuth.stateHash(state), slackOAuthStateUntil: new Date(Date.now() + 10 * 60 * 1000) } });
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.json({ url });
  } catch { res.status(500).json({ message: "Could not start Slack installation." }); }
});
require("../routes/outbound")(router, publicSettings);
router.put("/:id/:channel", async (req, res) => {
  const { channel } = req.params;
  if (!["slack", "email", "discord"].includes(channel)) return res.status(400).json({ message: "Choose Slack, Discord or email." });
  try {
    const { enabled, cadence, webhook, channelId, disconnect = false } = req.body;
    if (typeof enabled !== "boolean" || !["hourly", "daily"].includes(cadence) || typeof disconnect !== "boolean") return res.status(400).json({ message: "Choose whether to enable delivery and an hourly or daily schedule." });
    const owner = accessFilter(req.user.id, req.params.id, "own");
    const project = await Project.findOne(owner).select("+slackWebhookEncrypted +slackBotTokenEncrypted +discordWebhookEncrypted").lean();
    if (!project) return res.status(404).json({ message: "Project not found" });
    if (channel === "email" && enabled && !emailReady()) return res.status(503).json({ message: "Email delivery needs a configured SMTP or Resend transport on the server." });
    const prefix = `notifications.${channel}`;
    const previous = project.notifications?.[channel] || {};
    const set = { [`${prefix}.enabled`]: disconnect ? false : enabled, [`${prefix}.cadence`]: cadence, [`${prefix}.error`]: "" };
    const unset = { [`${prefix}.lockToken`]: 1, [`${prefix}.lockUntil`]: 1, ...(!enabled || disconnect ? { [`${prefix}.pendingUntil`]: 1, [`${prefix}.pendingSummary`]: 1 } : {}) };
    if (channel === "discord") {
      if (disconnect) unset.discordWebhookEncrypted = 1;
      else if (webhook) set.discordWebhookEncrypted = encrypt(validateDiscordWebhook(webhook));
      else if (enabled && !project.discordWebhookEncrypted) return res.status(400).json({ message: "Add a Discord webhook first." });
    }
    if (channel === "slack") {
      if (disconnect) { unset.slackWebhookEncrypted = 1; unset.slackBotTokenEncrypted = 1; unset.slackChannelId = 1; unset.slackWorkspace = 1; unset.slackChannel = 1; unset.slackOAuthStateHash = 1; unset.slackOAuthStateUntil = 1; }
      else if (webhook) { set.slackWebhookEncrypted = encrypt(validateSlackWebhook(webhook)); unset.slackBotTokenEncrypted = 1; unset.slackChannelId = 1; unset.slackWorkspace = 1; unset.slackChannel = 1; }
      else if (enabled && !project.slackWebhookEncrypted && !project.slackBotTokenEncrypted) return res.status(400).json({ message: "Add a Slack incoming webhook first." });
    }
    if (channel === "slack" && channelId && !webhook && !disconnect && channelId !== project.slackChannelId) {
      if (!project.slackBotTokenEncrypted) return res.status(409).json({ message: "Reconnect Slack to grant channel access." });
      const destination = await selectedChannel(decrypt(project.slackBotTokenEncrypted), channelId);
      set.slackChannelId = destination.id;
      set.slackChannel = destination.name;
    }
    if (enabled && !disconnect) {
      // Paused periods are intentionally excluded when resuming.
      if (!previous.enabled || !previous.since) set[`${prefix}.since`] = new Date();
      set[`${prefix}.nextRunAt`] = new Date(Date.now() + intervalMs(cadence));
    }
    const update = { $set: set, $unset: unset };
    if (disconnect && channel !== "email") {
      update.$pull = { "notifications.recap.channels": channel };
      unset["notifications.recap.lockToken"] = unset["notifications.recap.lockUntil"] = 1;
      if (project.notifications?.recap?.channels?.every(item => item === channel)) {
        set["notifications.recap.enabled"] = false;
        unset["notifications.recap.nextRunAt"] = unset["notifications.recap.pending"] = 1;
      }
    }
    const updated = await Project.findOneAndUpdate(owner, update, { returnDocument: "after", runValidators: true }).select("+slackWebhookEncrypted +slackBotTokenEncrypted +discordWebhookEncrypted").lean();
    res.json(publicSettings(updated, req.user.email));
  } catch (error) { res.status(error.status || 500).json({ message: error.status ? error.message : "Could not save integration." }); }
});
router.post("/:id/:channel/test", async (req, res) => {
  const { channel } = req.params;
  if (!["slack", "email", "discord"].includes(channel)) return res.status(400).json({ message: "Choose Slack, Discord or email." });
  const prefix = `notifications.${channel}`;
  try {
    const owner = accessFilter(req.user.id, req.params.id, "own");
    const existing = await Project.findOne(owner).select("+slackWebhookEncrypted +slackBotTokenEncrypted +discordWebhookEncrypted").lean();
    if (!existing) return res.status(404).json({ message: "Project not found" });
    if (channel === "discord" && !existing.discordWebhookEncrypted) return res.status(400).json({ message: "Save a Discord connection first." });
    if (channel === "slack" && !existing.slackWebhookEncrypted && !existing.slackBotTokenEncrypted) return res.status(400).json({ message: "Save a Slack connection first." });
    if (channel === "email" && !emailReady()) return res.status(503).json({ message: "Email delivery is not configured on the server." });
    const project = await Project.findOneAndUpdate({ ...owner, $or: [{ [`${prefix}.testAfter`]: null }, { [`${prefix}.testAfter`]: { $lte: new Date() } }] }, { $set: { [`${prefix}.testAfter`]: new Date(Date.now() + 60000) } }, { returnDocument: "after" }).select("+slackWebhookEncrypted +slackBotTokenEncrypted +discordWebhookEncrypted").lean();
    if (!project) return res.status(429).json({ message: "Wait a minute before sending another test." });
    await deliverDigest({ project, channel, count: 3, recipient: req.user.email, test: true, batchId: randomUUID(), summary: { tldr: "This is a made-up example. Real ones sum up what people wrote since the last digest.", features: ["Search forgets the last filter, so people set it again every time.", "The export button is hard to find on phones.", "Two people asked for a dark theme."] } });
    res.json({ message: "Test digest sent. Check your destination." });
  } catch (error) {
    if (error.deliveryRejected) await Project.updateOne(accessFilter(req.user.id, req.params.id, "own"), { $unset: { [`${prefix}.testAfter`]: 1 } }).catch(() => {});
    const safe = /^(Email|Slack) delivery (failed|is not configured)/.test(error.message);
    res.status(502).json({ message: safe ? error.message : "The test delivery could not be confirmed. Check the destination before trying again." });
  }
});
module.exports = router;
