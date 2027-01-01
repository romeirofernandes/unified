const express = require("express");
const Project = require("../models/Project");
const Screenshot = require("../models/Screenshot");
const { accessFilter } = require("../services/project-access");
const { decryptBuffer } = require("../services/secret-storage");
const router = express.Router();

router.get("/:projectId/:feedbackId/screenshot", async (req, res) => {
  const { projectId, feedbackId } = req.params;
  const missing = () => res.status(404).json({ message: "Screenshot not found." });
  if (![projectId, feedbackId].every(id => /^[a-f\d]{24}$/i.test(id))) return missing();
  try {
    if (!await Project.exists(accessFilter(req.user.id, projectId))) return missing();
    const image = await Screenshot.findOne({ _id: feedbackId, projectId, expiresAt: { $gt: new Date() } }).select("+encrypted").lean();
    if (!image) return missing();
    const bytes = decryptBuffer(image.encrypted);
    res.set({
      "Content-Type": image.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    }).send(bytes);
  } catch { res.status(500).json({ message: "Could not load screenshot." }); }
});

module.exports = router;
