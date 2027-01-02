const express = require("express");
const Project = require("../models/Project");
const { accessFilter, listFilter } = require("../services/project-access");
const { createHash } = require("node:crypto");
const Feedback = require("../models/Feedback");
const { draft } = require("../services/decision-draft");
const { consumeLimit } = require("../services/rate-limit");
const { decisionMemory } = require("../services/decision-memory");
const { itemFor } = require("../services/feedback-item");
const { overview, health, filters } = require("../services/project-health");

const router = express.Router();
const validId = value => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

router.get("/overview", async (req, res) => {
  const projects = await Project.find(listFilter(req.user.id)).select("_id").lean();
  res.json(await overview(projects.map(project => project._id)));
});

router.use("/:projectId", async (req, res, next) => {
  if (!validId(req.params.projectId)) return res.status(400).json({ message: "Invalid project." });
  const access = accessFilter(req.user.id, req.params.projectId, req.method === "POST" ? "edit" : "view");
  req.project = await Project.findOne(access)
    .select(req.path === "/health" ? "_id" : "userId members fields shippingUpdatesEnabled +workbenchIssues").lean();
  if (!req.project) return res.status(404).json({ message: "Project not found." });
  next();
});

router.get("/:projectId/health", async (req, res) => {
  res.json(await health(req.project._id));
});

const pageSize = 30;

function containsText(project, q) {
  const privateIds = project.fields.filter(field => field.type === "email").map(field => String(field._id));
  const contains = value => ({ $gte: [{ $indexOfCP: [{ $toLower: value }, { $literal: q.toLowerCase() }] }, 0] });
  return { $or: [
    contains("$outcome.note"), contains("$outcome.owner"),
    { $anyElementTrue: [{ $map: {
      input: { $objectToArray: "$formAnswers" }, as: "field",
      in: { $cond: [
        { $and: [
          { $eq: [{ $type: "$$field.v" }, "string"] },
          { $not: [{ $in: ["$$field.k", privateIds] }] },
          { $eq: [{ $indexOfCP: ["$$field.k", "@"] }, -1] },
        ] },
        contains("$$field.v"), false,
      ] },
    } }] },
  ] };
}

function answerQuery(project, { state = "all", filter = "", q = "", cursor, ...extra }) {
  const options = filters(new Date());
  if (Object.keys(extra).length || !["all", "planned", "fixed", "declined"].includes(state)
    || !["", ...Object.keys(options)].includes(filter) || typeof q !== "string" || q.length > 120 || q.includes("\0")) return null;
  const scope = createHash("sha256").update(JSON.stringify([project._id, state, filter, q])).digest("hex").slice(0, 16);
  const where = { projectId: project._id, "outcome.decidedAt": { $type: "date" } };
  if (state !== "all") where["outcome.state"] = state;
  const conditions = [];
  if (filter) conditions.push(options[filter]);
  if (q.trim()) conditions.push(containsText(project, q.trim()));
  if (conditions.length) where.$expr = { $and: conditions };
  if (cursor !== undefined) {
    if (typeof cursor !== "string" || cursor.length > 80) return null;
    const [prefix, time, id, ...rest] = cursor.split(".");
    const date = new Date(Number(time));
    if (rest.length || prefix !== scope || !/^\d+$/.test(time) || !Number.isFinite(+date) || !validId(id)) return null;
    where.$or = [{ "outcome.decidedAt": { $lt: date } }, { "outcome.decidedAt": date, _id: { $lt: id } }];
  }
  return { where, cursorFor: row => [scope, +row.outcome.decidedAt, row._id].join(".") };
}

// One pass over the same answers the list searches, so every view can say how many it holds.
async function answerCounts(project, q) {
  const { overdue, confirmed, awaiting } = filters(new Date());
  const tally = condition => ({ $sum: { $cond: [condition, 1, 0] } });
  const is = state => tally({ $eq: ["$outcome.state", state] });
  const [row] = await Feedback.aggregate([
    { $match: answerQuery(project, { q }).where },
    { $group: { _id: null, all: { $sum: 1 }, planned: is("planned"), fixed: is("fixed"), declined: is("declined"),
      overdue: tally(overdue), confirmed: tally(confirmed), awaiting: tally(awaiting) } },
    { $unset: "_id" },
  ]).option({ maxTimeMS: 3000 });
  return row || { all: 0, planned: 0, fixed: 0, declined: 0, overdue: 0, confirmed: 0, awaiting: 0 };
}

router.get("/:projectId/answers", async (req, res) => {
  const page = answerQuery(req.project, req.query);
  if (!page) return res.status(400).json({ message: "Invalid answer search or cursor." });
  const [rows, counts] = await Promise.all([
    Feedback.find(page.where).select("+subscriptionEmail")
      .sort({ "outcome.decidedAt": -1, _id: -1 }).limit(pageSize + 1).maxTimeMS(3000).lean(),
    req.query.cursor === undefined ? answerCounts(req.project, req.query.q) : undefined,
  ]);
  const nextCursor = rows.length > pageSize ? page.cursorFor(rows[pageSize - 1]) : null;
  res.json({ items: rows.slice(0, pageSize).map(row => itemFor(req.project, row)), nextCursor, ...(counts && { counts }) });
});

async function openResponse(req, res, next) {
  const { feedbackId } = req.params;
  if (!validId(feedbackId)) return res.status(400).json({ message: "Invalid response." });
  req.responseRow = await Feedback.findOne({ projectId: req.project._id, _id: feedbackId }).select("formAnswers issueIds outcome").lean();
  if (!req.responseRow) return res.status(404).json({ message: "Response not found." });
  if (req.responseRow.outcome) return res.status(409).json({ message: "This response already has an answer." });
  next();
}

router.get("/:projectId/similar/:feedbackId", openResponse, async (req, res) => {
  const { matches } = await decisionMemory(req.project, req.responseRow);
  res.json({ matches });
});

router.post("/:projectId/draft/:feedbackId", openResponse, async (req, res) => {
  await consumeLimit("decision-draft:" + req.user.id, 10);
  const memory = await decisionMemory(req.project, req.responseRow);
  if (!memory.matches.length) return res.status(409).json({ message: "No similar answers were found." });
  let answer;
  try {
    answer = await draft(memory);
  } catch (error) {
    return res.status(error.status === 503 ? 503 : 502).json({ message: "Could not draft an answer. Please try again later." });
  }
  const projectId = req.project._id;
  if (!await Project.exists(accessFilter(req.user.id, projectId, "edit"))) return res.status(404).json({ message: "Project not found." });
  if (!await Feedback.exists({ projectId, _id: req.responseRow._id, outcome: null })) {
    return res.status(409).json({ message: "This response is no longer open." });
  }
  res.json(answer);
});

router.use((error, req, res, next) => {
  if (error.status === 429) return res.status(429).json({ message: "Too many requests. Please try again in a minute." });
  res.status(500).json({ message: "Could not load feedback insights." });
});

module.exports = router;
