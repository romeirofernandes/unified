const { randomBytes, createHash } = require("node:crypto");
const ApiToken = require("../models/ApiToken");
const Project = require("../models/Project");
const User = require("../models/User");
const { accessFilter } = require("./project-access");
const { consumeLimit } = require("./rate-limit");

const validId = value => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
const digest = secret => createHash("sha256").update(secret).digest("hex");

async function issue(projectId, createdBy, name, scope) {
  const secret = "ua_" + randomBytes(32).toString("hex");
  const taken = await ApiToken.distinct("slot", { projectId });
  for (let slot = 0; slot < 10; slot++) {
    if (taken.includes(slot)) continue;
    try {
      const token = await ApiToken.create({ projectId, createdBy, name, scope, hash: digest(secret), slot });
      return { token, secret };
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.slot) throw error;
    }
  }
  return null;
}

async function authenticate(req, res, next) {
  res.set("Cache-Control", "no-store");
  await consumeLimit("code-ip:" + req.ip, 300);
  const match = /^Bearer +(ua_[a-f0-9]{64})$/i.exec(req.get("Authorization") || "");
  const token = match && await ApiToken.findOne({ hash: digest(match[1]) }).lean();
  const reject = () => res.set("WWW-Authenticate", "Bearer").status(401).json({ message: "Invalid API token." });
  if (!token) return reject();
  await consumeLimit("code-token:" + token._id, 120);
  const [user, project] = await Promise.all([
    User.exists({ _id: token.createdBy, deleting: { $ne: true } }),
    Project.findOne(accessFilter(token.createdBy, token.projectId, "edit"))
      .select("fields shippingUpdatesEnabled workbenchIssues").lean(),
  ]);
  if (!user || !project) return reject();
  const now = new Date();
  const cutoff = new Date(now - 60000);
  if (!token.lastUsedAt || token.lastUsedAt <= cutoff) {
    const updated = await ApiToken.updateOne({ _id: token._id, $or: [
      { lastUsedAt: null }, { lastUsedAt: { $lte: cutoff } },
    ] }, { $set: { lastUsedAt: now } });
    if (!updated.matchedCount && !await ApiToken.exists({ _id: token._id })) return reject();
  }
  req.access = { token, project };
  next();
}

function failure(error, req, res, next) {
  if (error.status === 429) return res.status(429).json({ message: "Too many requests. Try again in a minute." });
  res.status(500).json({ message: "Could not complete the request." });
}

module.exports = { authenticate, issue, validId, failure };
