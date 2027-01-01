const { redact } = require("./feedback-item");

function validateDiscordWebhook(value) {
  if (typeof value !== "string" || !/^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(value)) {
    throw Object.assign(new Error("Enter a Discord incoming webhook URL."), { status: 400 });
  }
  return value;
}

// Escaping the link would break it, so only the text before it is escaped.
function discordPayload(text) {
  const [, body, link = ""] = redact(text).match(/^([\s\S]*?)(\n\nView responses: https?:\/\/\S+)?$/);
  const content = body.replace(/[\\`*_~|>[\]()<#\-+.!]/g, "\\$&").slice(0, 2000 - link.length).replace(/(?:[\ud800-\udbff]|(?<!\\)(?:\\\\)*\\)$/, "");
  return { content: content + link, allowed_mentions: { parse: [] }, flags: 4 };
}

module.exports = { validateDiscordWebhook, discordPayload };
