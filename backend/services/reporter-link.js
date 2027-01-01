const { createHmac, timingSafeEqual } = require("node:crypto");
const { reporterKey } = require("./secret-storage");

function signature(id) {
  return createHmac("sha256", reporterKey()).update(String(id)).digest("base64url");
}

function reportUrl(id) {
  const base = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
  return `${base}/r/${id}.${signature(id)}`;
}

// The response is already saved, so a missing signing key must not look like a failed submission.
function submissionUrl(id) {
  try { return reportUrl(id); } catch { return null; }
}

function reportId(token) {
  const match = /^([a-f0-9]{24})\.([\w-]{43})$/.exec(token);
  if (!match || !timingSafeEqual(Buffer.from(match[2]), Buffer.from(signature(match[1])))) return null;
  return match[1];
}

module.exports = { reportUrl, submissionUrl, reportId };
