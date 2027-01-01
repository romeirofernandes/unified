const express = require("express");
const { Types } = require("mongoose");
const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const { notifyFixed } = require("../services/feedback-subscriptions");
const { accessFilter, roleOf } = require("../services/project-access");
const { itemFor } = require("../services/feedback-item");

const router = express.Router();
const { withWebhook } = require("../services/webhook-worker");
const eventFor = state => state === "open" ? "feedback.reopened" : "feedback.answered";
const states = ["open", "planned", "fixed", "declined"];
const validId = value => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
const pageSize = 30;
const validTime = value => typeof value === "string" && value.length <= 30 && Number.isFinite(Date.parse(value));
// The answer the editor was looking at. A reporter saying "still broken" in between must not be overwritten.
const lastSeen = at => at === undefined ? {} : { "outcome.decidedAt": at && new Date(at) };

function validDueDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/.test(value)) return false;
  const date = new Date(value);
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value.slice(0, 10)) return false;
  // Overdue dates stay valid, so a late promise can still be edited or restored by undo.
  const [first, last] = [-2, 2].map(years => new Date(new Date().setUTCFullYear(new Date().getUTCFullYear() + years)));
  return date >= first && date <= last;
}

function validPatch(body, bulk, project) {
  if (!body || !states.includes(body.state)) return false;
  const keys = ["state", "note", "owner", "dueAt", "ownerId", ...(bulk ? ["feedbackIds", "seen"] : ["notify", "decidedAt"])];
  if (Object.keys(body).some(key => !keys.includes(key))) return false;
  for (const [key, limit] of [["note", 1000], ["owner", 80]]) {
    if (body[key] !== undefined && (typeof body[key] !== "string" || body[key].length > limit)) return false;
  }
  if (body.dueAt != null && (body.state !== "planned" || !validDueDate(body.dueAt))) return false;
  if (body.ownerId != null && (!validId(body.ownerId) || !roleOf(project, body.ownerId.toLowerCase()))) return false;
  if (!bulk && body.decidedAt != null && !validTime(body.decidedAt)) return false;
  if (!bulk) return body.notify === undefined || typeof body.notify === "boolean";
  const ids = body.feedbackIds;
  if (body.seen !== undefined && (!body.seen || typeof body.seen !== "object" || Array.isArray(body.seen)
    || Object.entries(body.seen).some(([id, at]) => !validId(id) || (at !== null && !validTime(at))))) return false;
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

const kept = key => ({ $ifNull: ["$outcome." + key, "$$REMOVE"] });

function change({ state, note = "", owner = "", notify = false, dueAt, ownerId }, at = new Date()) {
  const fixed = state === "fixed";
  const entry = { event: state === "open" ? "reopened" : state, note: note.trim(), at };
  const set = {
    proposal: "$$REMOVE", outcomeNotify: fixed && notify,
    history: { $slice: [{ $concatArrays: [{ $ifNull: ["$history", []] }, { $literal: [entry] }] }, -50] },
    outcome: state === "open" ? "$$REMOVE" : {
      state, note: { $literal: entry.note }, owner: { $literal: owner.trim() }, decidedAt: at,
      notifiedAt: fixed ? { $ifNull: ["$outcome.notifiedAt", null] } : null,
      // Leaving a field out keeps what is saved. Null clears it.
      dueAt: state !== "planned" || dueAt === null ? "$$REMOVE" : dueAt ? new Date(dueAt) : kept("dueAt"),
      ownerId: ownerId === undefined ? kept("ownerId") : ownerId ? new Types.ObjectId(ownerId) : "$$REMOVE",
    },
  };
  if (fixed) {
    // A denial permits another delivery. Edits and manual reopens must not
    // bypass an earlier successful or uncertain send, including legacy rows.
    const denied = { $eq: ["$verdict.answer", "no"] };
    const round = { $max: [1, { $ifNull: ["$fixRound", 0] }] };
    set.fixRound = { $cond: [denied, { $add: [round, 1] }, round] };
    set.verdict = { $cond: [{ $eq: ["$outcome.state", "fixed"] }, "$verdict", "$$REMOVE"] };
    set.shippingClaims = { $cond: [denied, [], "$shippingClaims"] };
    set.shippedIssueIds = { $cond: [denied, [], "$shippedIssueIds"] };
  }
  return [{ $set: set }];
}

router.use("/:projectId", async (req, res, next) => {
  if (!validId(req.params.projectId)) return res.status(400).json({ message: "Invalid project." });
  req.project = await Project.findOne(accessFilter(req.user.id, req.params.projectId, req.method === "GET" ? "view" : "edit"))
    .select("name fields userId members shippingUpdatesEnabled notifications.webhook.enabled +workbenchIssues").lean();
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
  if (!validPatch(req.body, true, req.project)) return res.status(400).json({ message: "Invalid bulk outcome." });
  const projectId = req.project._id;
  const { feedbackIds, seen = {} } = req.body;
  const at = new Date();
  const { modifiedCount, rows } = await withWebhook(req.project, eventFor(req.body.state), async session => {
    const { modifiedCount } = await Feedback.updateMany({ projectId, $or: feedbackIds.map(id => ({ _id: id, ...lastSeen(seen[id]) })) }, change(req.body, at), { runValidators: true, updatePipeline: true, session });
    const rows = await Feedback.find({ projectId, _id: { $in: feedbackIds }, "history.at": at })
      .session(session).select(session ? "formAnswers outcome" : "_id").lean();
    return { modifiedCount, rows };
  });
  const saved = new Set(rows.map(row => String(row._id)));
  res.json({ updated: modifiedCount, decidedAt: at, skipped: feedbackIds.filter(id => !saved.has(id.toLowerCase())), counts: await counts(projectId) });
});

router.patch("/:projectId/:feedbackId", async (req, res) => {
  if (!validId(req.params.feedbackId) || !validPatch(req.body, false, req.project)) return res.status(400).json({ message: "Invalid outcome." });
  const projectId = req.project._id;
  const row = await withWebhook(req.project, eventFor(req.body.state), session => Feedback.findOneAndUpdate({ projectId, _id: req.params.feedbackId, ...lastSeen(req.body.decidedAt) }, change(req.body),
    { returnDocument: "after", runValidators: true, updatePipeline: true, session }).select("+subscriptionEmail").lean());
  if (!row && await Feedback.exists({ projectId, _id: req.params.feedbackId })) return res.status(409).json({ message: "It changed while you were looking at it. Check the latest version, then try again." });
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
