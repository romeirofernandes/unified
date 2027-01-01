const express = require("express");
const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const { notifyFixed } = require("../services/feedback-subscriptions");
const { accessFilter } = require("../services/project-access");
const { itemFor } = require("../services/feedback-item");

const router = express.Router();
const states = ["open", "planned", "fixed", "declined"];
const validId = value => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
const pageSize = 30;

function validPatch(body, bulk) {
  if (!body || !states.includes(body.state)) return false;
  const keys = ["state", "note", "owner", bulk ? "feedbackIds" : "notify"];
  if (Object.keys(body).some(key => !keys.includes(key))) return false;
  for (const [key, limit] of [["note", 1000], ["owner", 80]]) {
    if (body[key] !== undefined && (typeof body[key] !== "string" || body[key].length > limit)) return false;
  }
  if (!bulk) return body.notify === undefined || typeof body.notify === "boolean";
  const ids = body.feedbackIds;
  return Array.isArray(ids) && ids.length > 0 && ids.length <= 100 && ids.every(validId)
    && new Set(ids.map(id => id.toLowerCase())).size === ids.length;
}

function pageQuery({ state = "open", cursor, ...extra }) {
  if (Object.keys(extra).length || ![...states, "all"].includes(state)) return null;
  const open = state === "open";
  const key = open ? "timestamp" : "outcome.decidedAt";
  const direction = open ? 1 : -1;
  const filter = state === "all" ? {} : { "outcome.state": open ? null : state };
  if (cursor !== undefined) {
    if (typeof cursor !== "string" || cursor.length > 80) return null;
    const [scope, time, id, ...rest] = cursor.split(".");
    if (rest.length || scope !== state || !validId(id)) return null;
    const date = time === "none" && state === "all" ? null : new Date(Number(time));
    if (date && (!/^\d+$/.test(time) || !Number.isFinite(+date))) return null;
    const after = open ? "$gt" : "$lt";
    filter.$or = [{ [key]: date, _id: { [after]: id } }];
    if (date) filter.$or.push({ [key]: { [after]: date } });
    // MongoDB's date comparisons exclude missing values. Undecided rows sort last.
    if (date && state === "all") filter.$or.push({ [key]: null });
  }
  return {
    filter, sort: { [key]: direction, _id: direction },
    cursorFor: row => `${state}.${(open ? row.timestamp : row.outcome?.decidedAt)?.getTime() ?? "none"}.${row._id}`,
  };
}

async function counts(projectId) {
  const groups = await Feedback.aggregate([
    { $match: { projectId } },
    { $group: { _id: { $ifNull: ["$outcome.state", "open"] }, count: { $sum: 1 } } },
  ]);
  const result = { open: 0, planned: 0, fixed: 0, declined: 0 };
  for (const group of groups) result[group._id] = group.count;
  return result;
}

function change({ state, note = "", owner = "", notify = false }) {
  if (state === "open") return { $unset: { outcome: 1, proposal: 1 }, $set: { outcomeNotify: false } };
  return { $unset: { proposal: 1 }, $set: {
    outcomeNotify: state === "fixed" && notify, "outcome.state": state, "outcome.note": note.trim(), "outcome.owner": owner.trim(),
    "outcome.decidedAt": new Date(), ...(state !== "fixed" && { "outcome.notifiedAt": null }),
  } };
}

router.use("/:projectId", async (req, res, next) => {
  if (!validId(req.params.projectId)) return res.status(400).json({ message: "Invalid project." });
  req.project = await Project.findOne(accessFilter(req.user.id, req.params.projectId, req.method === "GET" ? "view" : "edit"))
    .select("name fields shippingUpdatesEnabled +workbenchIssues").lean();
  if (!req.project) return res.status(404).json({ message: "Project not found." });
  next();
});

router.get("/:projectId", async (req, res) => {
  const page = pageQuery(req.query);
  if (!page) return res.status(400).json({ message: "Invalid state or cursor." });
  const projectId = req.project._id;
  const [rows, totals] = await Promise.all([
    Feedback.find({ projectId, ...page.filter }).select("+subscriptionEmail").sort(page.sort).limit(pageSize + 1).lean(),
    counts(projectId),
  ]);
  const nextCursor = rows.length > pageSize ? page.cursorFor(rows[pageSize - 1]) : null;
  res.json({ items: rows.slice(0, pageSize).map(row => itemFor(req.project, row)), counts: totals, nextCursor });
});

router.patch("/:projectId", async (req, res) => {
  if (!validPatch(req.body, true)) return res.status(400).json({ message: "Invalid bulk outcome." });
  const projectId = req.project._id;
  const { modifiedCount } = await Feedback.updateMany({ projectId, _id: { $in: req.body.feedbackIds } }, change(req.body), { runValidators: true });
  res.json({ updated: modifiedCount, counts: await counts(projectId) });
});

router.patch("/:projectId/:feedbackId", async (req, res) => {
  if (!validId(req.params.feedbackId) || !validPatch(req.body, false)) return res.status(400).json({ message: "Invalid outcome." });
  const projectId = req.project._id;
  const row = await Feedback.findOneAndUpdate({ projectId, _id: req.params.feedbackId }, change(req.body),
    { new: true, runValidators: true }).select("+subscriptionEmail").lean();
  if (!row) return res.status(404).json({ message: "Response not found." });
  const item = itemFor(req.project, row);
  let notification = "skipped";
  if (req.body.notify && row.outcome?.state === "fixed" && item.canReply) {
    notification = await notifyFixed(req.project, row, item.issues);
    if (notification === "sent") item.outcome.notifiedAt = row.outcome.notifiedAt;
  }
  res.json({ item, counts: await counts(projectId), notification });
});

router.use((error, req, res, next) => {
  res.status(500).json({ message: "Could not process feedback outcomes." });
});

module.exports = router;
