const express = require("express");
const Feedback = require("../models/Feedback");
const Project = require("../models/Project");
const { redact, mainMessage } = require("../services/feedback-item");
const { consumeLimit } = require("../services/rate-limit");
const { reportId } = require("../services/reporter-link");
const { withWebhook } = require("../services/webhook-worker");
const router = express.Router();

function report({ name, appearance, theme, fields }, row) {
  const { outcome, verdict } = row;
  if (appearance?.launcher?.label) appearance.launcher.label = redact(appearance.launcher.label);
  return {
    project: { name: redact(name), appearance, theme },
    message: mainMessage(fields, row.formAnswers || {}),
    submittedAt: row.timestamp, status: outcome?.state || "received",
    note: redact(outcome?.note || ""), dueAt: outcome?.dueAt ?? null, decidedAt: outcome?.decidedAt ?? null,
    history: (row.history || []).slice(-50).map(({ event, note, at }) => ({ event, note: redact(note), at })),
    verdict: verdict ? { answer: verdict.answer, note: redact(verdict.note), at: verdict.at } : null,
    canVerify: outcome?.state === "fixed" && !verdict,
  };
}

const missing = res => res.status(404).json({ message: "Report not found." });
const conflict = res => res.status(409).json({ message: "This fix is no longer waiting for an answer." });

router.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  await consumeLimit(`reports:${req.method}:${req.ip}`, req.method === "POST" ? 20 : 120);
  next();
});

router.param("token", async (req, res, next, token) => {
  const id = reportId(token);
  if (!id) return missing(res);
  req.row = await Feedback.findById(id).select("projectId timestamp formAnswers outcome history verdict fixRound").lean();
  if (!req.row) return missing(res);
  req.project = await Project.findById(req.row.projectId).select("name appearance theme fields notifications.webhook.enabled").lean();
  if (!req.project) return missing(res);
  next();
});

router.get("/:token", (req, res) => res.json(report(req.project, req.row)));

router.post("/:token/verdict", async (req, res) => {
  const { fixed, note = "" } = req.body || {};
  if (typeof fixed !== "boolean" || typeof note !== "string" || note.length > 1000 ||
    Object.keys(req.body).some(key => !["fixed", "note"].includes(key))) {
    return res.status(400).json({ message: "Provide a yes or no answer and an optional note." });
  }
  const { _id, projectId, outcome, verdict, fixRound } = req.row;
  if (outcome?.state !== "fixed" || verdict) return conflict(res);
  const at = new Date();
  const entry = { event: fixed ? "confirmed" : "denied", note: note.trim(), at };
  const row = await withWebhook(req.project, fixed ? "feedback.confirmed" : "feedback.reopened", session => Feedback.findOneAndUpdate({
    _id, projectId, "outcome.state": "fixed", "outcome.decidedAt": outcome.decidedAt,
    fixRound: fixRound ?? null, verdict: null,
  }, {
    $set: { verdict: { answer: fixed ? "yes" : "no", note: entry.note, at }, outcomeNotify: false },
    ...(!fixed && { $unset: { outcome: 1 } }),
    $push: { history: { $each: [entry], $slice: -50 } },
  }, { returnDocument: "after", runValidators: true, session }).lean());
  if (!row) return await Feedback.exists({ _id, projectId }) ? conflict(res) : missing(res);
  res.json(report(req.project, row));
});

router.use((req, res) => missing(res));
router.use((error, req, res, next) => {
  if (error.status === 429) return res.status(429).json({ message: error.message });
  if (error instanceof URIError) return missing(res);
  res.status(503).json({ message: "Report temporarily unavailable." });
});

module.exports = router;
