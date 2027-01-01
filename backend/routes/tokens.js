const router = require("express").Router();
const ApiToken = require("../models/ApiToken");
const Feedback = require("../models/Feedback");
const Project = require("../models/Project");
const { accessFilter } = require("../services/project-access");
const { issue, validId, failure } = require("../services/api-token");
const { redact } = require("../services/feedback-item");

function summary({ _id, name, scope, createdAt, lastUsedAt }) {
  return { _id, name: redact(name), scope, createdAt, lastUsedAt };
}

router.use("/:projectId", async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const { projectId } = req.params;
  if (!validId(projectId) || !await Project.exists(accessFilter(req.user.id, projectId, "edit"))) {
    return res.status(404).json({ message: "Project not found." });
  }
  next();
});

router.get("/:projectId", async (req, res) => {
  const tokens = await ApiToken.find({ projectId: req.params.projectId }).sort({ createdAt: -1 }).lean();
  res.json({ tokens: tokens.map(summary) });
});

router.post("/:projectId", async (req, res) => {
  const { name, scope } = req.body || {};
  if (typeof name !== "string" || !name.trim() || name.length > 80 || !["read", "write"].includes(scope)) {
    return res.status(400).json({ message: "Choose a name up to 80 characters and read or write access." });
  }
  const result = await issue(req.params.projectId, req.user.id, redact(name.trim()), scope);
  if (!result) return res.status(409).json({ message: "Revoke a token first. Each project can have 10." });
  res.status(201).json({ token: summary(result.token), secret: result.secret });
});

router.delete("/:projectId/:tokenId", async (req, res) => {
  const { projectId, tokenId } = req.params;
  if (!validId(tokenId) || !(await ApiToken.deleteOne({ projectId, _id: tokenId })).deletedCount) {
    return res.status(404).json({ message: "Token not found." });
  }
  res.sendStatus(204);
});

router.delete("/:projectId/proposals/:feedbackId", async (req, res) => {
  const { projectId, feedbackId } = req.params;
  if (!validId(feedbackId) || !(await Feedback.updateOne({ projectId, _id: feedbackId },
    { $unset: { proposal: 1 } })).matchedCount) {
    return res.status(404).json({ message: "Response not found." });
  }
  res.sendStatus(204);
});

router.use(failure);
module.exports = router;
