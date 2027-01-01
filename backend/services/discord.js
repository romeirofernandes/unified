const { redact } = require("./feedback-item");

function validateDiscordWebhook(value) {
  if (typeof value !== "string" || !/^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(value)) {
    throw Object.assign(new Error("Enter a Discord incoming webhook URL."), { status: 400 });
  }
  return value;
}

function discordPayload(text) {
  const content = redact(text).replace(/[\\`*_~|>[\]()<#\-+.!]/g, "\\$&");
  return { content: content.slice(0, 2000).replace(/[\ud800-\udbff]$/, ""), allowed_mentions: { parse: [] }, flags: 4 };
}

module.exports = { validateDiscordWebhook, discordPayload };
