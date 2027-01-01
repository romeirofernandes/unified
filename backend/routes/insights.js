const express = require("express");
const Project = require("../models/Project");
const { accessFilter, listFilter } = require("../services/project-access");
const { overview, health } = require("../services/project-health");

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
    .select(req.path === "/health" ? "_id" : "fields shippingUpdatesEnabled +workbenchIssues").lean();
  if (!req.project) return res.status(404).json({ message: "Project not found." });
  next();
});

router.get("/:projectId/health", async (req, res) => {
  res.json(await health(req.project._id));
});

router.use((error, req, res, next) => {
  res.status(500).json({ message: "Could not load feedback insights." });
});

module.exports = router;
