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
      .select("userId members fields shippingUpdatesEnabled workbenchIssues").lean(),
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

const Feedback = require("../models/Feedback");
const { itemFor, redact } = require("./feedback-item");
const answers = ["planned", "fixed", "declined"];
const states = ["open", ...answers, "all"];
class ReportError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function report(project, row) {
  const item = itemFor(project, row);
  if (item.context) {
    for (const key of Object.keys(item.context)) item.context[key] = redact(item.context[key]);
    for (const error of item.context.errors || []) error.message = redact(error.message);
  }
  return item;
}

async function list({ project }, { state = "open", q = "", cursor, ...extra }) {
  if (!states.includes(state) || typeof q !== "string" || q.length > 200 || Object.keys(extra).length) {
    throw new ReportError(400, "Invalid report filters.");
  }
  const filter = { projectId: project._id };
  if (state !== "all") filter["outcome.state"] = state === "open" ? null : state;
  if (cursor !== undefined) {
    const parts = typeof cursor === "string" && /^([a-z]+)\.(\d{1,15})\.([a-f0-9]{24})$/.exec(cursor);
    if (!parts || parts[1] !== state) throw new ReportError(400, "Invalid cursor.");
    const timestamp = new Date(Number(parts[2]));
    filter.$or = [{ timestamp: { $lt: timestamp } }, { timestamp, _id: { $lt: parts[3] } }];
  }

  // Search only what the caller can see. Bound each scan even for rare matches.
  const needle = q.trim().toLowerCase();
  const limit = needle ? 300 : 30;
  const rows = Feedback.find(filter).sort({ timestamp: -1, _id: -1 }).select("+subscriptionEmail")
    .limit(limit + 1).lean().cursor();
  const items = [];
  let scanned = 0, last;
  for await (const row of rows) {
    if (items.length === 30 || scanned === limit) {
      return { items, nextCursor: `${state}.${+last.timestamp}.${last._id}` };
    }
    last = row;
    scanned++;
    const item = report(project, row);
    if (!needle || Object.values(item.formAnswers).some(value => String(value).toLowerCase().includes(needle))) {
      items.push(item);
    }
  }
  return { items, nextCursor: null };
}

function target(project, id) {
  if (!validId(id)) throw new ReportError(400, "Invalid response ID.");
  return { projectId: project._id, _id: id };
}

async function get({ project }, id) {
  const row = await Feedback.findOne(target(project, id)).select("+subscriptionEmail").lean();
  if (!row) throw new ReportError(404, "Response not found.");
  return report(project, row);
}

async function propose({ token, project }, id, body) {
  if (token.scope !== "write") throw new ReportError(403, "Write access required.");
  const filter = target(project, id);
  const { state, note, ...extra } = body || {};
  if (!answers.includes(state) || typeof note !== "string" || !note.trim() || note.length > 1000 || Object.keys(extra).length) {
    throw new ReportError(400, "Choose planned, fixed or declined and add a note up to 1000 characters.");
  }
  const proposal = { state, note: redact(note.trim()).slice(0, 1000), by: token.name, at: new Date() };
  const row = await Feedback.findOneAndUpdate({ ...filter, "outcome.state": null },
    { $set: { proposal } }, { returnDocument: "after", runValidators: true }).select("+subscriptionEmail").lean();
  if (row) return report(project, row);
  if (await Feedback.exists(filter)) throw new ReportError(409, "This response already has an answer.");
  throw new ReportError(404, "Response not found.");
}

module.exports = { authenticate, issue, validId, failure, ReportError, states, answers, list, get, propose };
