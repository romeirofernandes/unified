const { redact } = require("./feedback-item");

function captureSettings(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.entries(value).some(([key, flag]) => !["details", "screenshot", "pins"].includes(key) || typeof flag !== "boolean")) {
    throw Object.assign(new Error("Use true or false for details, screenshots and pins."), { status: 400 });
  }
  return value;
}

function clean(value) {
  return typeof value === "string" ? value.replace(/[\p{Cc}\p{Cf}]/gu, "").trim() : "";
}

function pageUrl(value) {
  if (typeof value !== "string" || value.length > 8192) return;
  try {
    const url = new URL(clean(value));
    if (!["https:", "http:"].includes(url.protocol)) return;
    const path = url.pathname.split("/").map(segment => {
      const part = decodeURIComponent(segment);
      if (part.length >= 20 || /[@%/?#\p{Cc}\p{Cf}]|^\d+$|[a-f\d]{8,}|\d{5,}|^(?:token|key|sk|pk|ghp|secret|user|acct|cus|org|proj|usr)[_=-]/iu.test(part) ||
          (part.length >= 8 && /\d/.test(part) && /[a-z]/i.test(part))) return ":id";
      return segment;
    });
    return (url.origin + path.join("/")).slice(0, 500);
  } catch { return undefined; }
}

function errorMessage(value) {
  if (typeof value !== "string" || value.length > 8192) return "";
  // Cut before matching so a huge message can't stall the server, and drop a split last word so half a secret can't slip past.
  const text = clean(value);
  return redact(text.length > 1000 ? text.slice(0, 1000).replace(/\S*$/, "") : text)
    .replace(/\b(?:bearer|basic)\s+\S+/gi, "[redacted]")
    .replace(/\b(?:[\w-]*token|[\w-]*key|password|secret|authorization|cookie)["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|\S+)/gi, "[redacted]")
    .replace(/\b(?:api[ _-]?key|(?:access[ _-]?)?token|password|secret)\s+\S+/gi, "[redacted]")
    .replace(/\S+/g, word => /@|%40|(?:sk|pk|gh[pousr]|github_pat|xox[baprs]|uf)[-_]|[\w-]+\.[\w-]+\.[\w-]{8,}|[\w+/-]{20,}|\d{6,}/i.test(word) ? "[redacted]" : word)
    .slice(0, 300);
}

function cleanContext(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const result = {};
  const page = pageUrl(value.page);
  if (page) result.page = page;
  for (const [key, limit] of Object.entries({ browser: 120, system: 120, viewport: 20, language: 35, appVersion: 80 })) {
    const text = redact(clean(value[key])).slice(0, limit);
    if (text) result[key] = text;
  }
  if (Array.isArray(value.errors)) {
    const errors = [];
    for (const entry of value.errors.slice(0, 5)) {
      const message = errorMessage(entry?.message);
      if (!message) continue;
      const at = typeof entry.at === "string" || typeof entry.at === "number" ? new Date(entry.at) : null;
      errors.push(at && Number.isFinite(at.getTime()) ? { message, at } : { message });
    }
    if (errors.length) result.errors = errors;
  }
  if (Object.keys(result).length) return result;
}

const maxBytes = 1024 * 1024;
const png = Buffer.from("89504e470d0a1a0a", "hex");
const jpeg = Buffer.from("ffd8ff", "hex");

function readScreenshot(value) {
  if (typeof value !== "string") return;
  const header = /^data:(image\/(?:png|jpeg|webp));base64,/.exec(value);
  if (!header) return;
  const base64 = value.slice(header[0].length);
  if (base64.length > Math.ceil(maxBytes / 3) * 4 || base64.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return;
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > maxBytes || bytes.length < 12) return;
  const contentType = header[1];
  if (contentType === "image/png" && !bytes.subarray(0, 8).equals(png)) return;
  if (contentType === "image/jpeg" && !bytes.subarray(0, 3).equals(jpeg)) return;
  if (contentType === "image/webp" && (bytes.toString("latin1", 0, 4) !== "RIFF" || bytes.toString("latin1", 8, 12) !== "WEBP")) return;
  return { contentType, bytes };
}

module.exports = { captureSettings, pageUrl, cleanContext, readScreenshot };
