const express = require("express");
const mongoose = require("mongoose");
const Project = require("../models/Project");
const { Page, Entry, Item, Vote } = require("../models/PublicPage");
const { accessFilter } = require("../services/project-access");
const { validSlug, settingsFor, dashboard, issuesFor, follow } = require("../services/public-page");
const { publicText } = require("../services/pr-evidence");
const { redact } = require("../services/feedback-item");
const router = express.Router();

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
const missing = () => fail(404, "Not found.");
const invalid = () => fail(400, "Check the public page fields and try again.");
function text(value, limit) {
  if (typeof value !== "string" || value.length > limit) invalid();
  return redact(value.trim());
}

router.get("/:projectId", async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.projectId)) missing();
  const project = await Project.findOne(accessFilter(req.user.id, req.params.projectId)).select("name fields +workbenchIssues").lean();
  if (!project) missing();
  res.json(await dashboard(project));
});

function write(need, action) {
  return async (req, res) => {
    const { projectId, id } = req.params;
    if (!mongoose.isObjectIdOrHexString(projectId) || (id && !mongoose.isObjectIdOrHexString(id))) missing();
    const result = await mongoose.connection.transaction(async session => {
      // Serialize with project deletion, reset and membership changes.
      const project = await Project.findOneAndUpdate(accessFilter(req.user.id, projectId, need),
        { $inc: { writeVersion: 1 } }, { session }).select("name +workbenchIssues").lean();
      if (!project) missing();
      if (req.method !== "DELETE" && (!req.body || Array.isArray(req.body) || !Object.keys(req.body).length)) invalid();
      return action(project, session, req.body, id);
    });
    res.status(req.method === "POST" ? 201 : 200).json(result);
  };
}

router.put("/:projectId/settings", write("own", async (project, session, body) => {
  const settings = await settingsFor(project, session);
  for (const key of Object.keys(body)) {
    if (key === "tagline") settings.tagline = text(body.tagline, 300);
    else if (key === "slug" && validSlug(body.slug)) settings.slug = body.slug;
    else if (["enabled", "changelog", "board"].includes(key) && typeof body[key] === "boolean") settings[key] = body[key];
    else invalid();
  }
  await Page.updateOne({ _id: project._id }, { $set: settings }, { session, upsert: true });
  return settings;
}));

for (const [path, Model] of [["entries", Entry], ["items", Item]]) {
  const entry = Model === Entry;
  const save = write("edit", async (project, session, body, id) => {
    const projectId = project._id;
    const row = id ? await Model.findOne({ projectId, _id: id }).session(session) : new Model({ projectId });
    if (!row) missing();
    const issues = issuesFor(project);
    for (const key of Object.keys(body)) {
      const value = body[key];
      if (key === "title") row.title = text(value, 200);
      else if (key === (entry ? "body" : "description")) row[key] = text(value, 5000);
      else if (key === "issueId" && (value === null || (typeof value === "string" && issues.has(value)))) row.issueId = value;
      else if (entry && key === "quotes" && Array.isArray(value) && value.length <= 3) {
        row.quotes = value.map(quote => publicText(text(quote, 2000), 200)).filter(Boolean);
      } else if (entry && key === "status" && ["draft", "published"].includes(value)) {
        row.status = value;
        row.publishedAt = value === "published" ? row.publishedAt || new Date() : null;
      } else if (!entry && key === "hidden" && typeof value === "boolean") row.hidden = value;
      else if (!entry && key === "state" && ["planned", "in_progress", "shipped"].includes(value)) row.state = value;
      else invalid();
    }
    if (!row.title) invalid();
    if (!entry) row.state = follow(row.toObject(), issues)?.state || row.state;
    await row.save({ session });
    const { projectId: _, __v, ...result } = row.toObject();
    return result;
  });
  router.post("/:projectId/" + path, save);
  router.patch("/:projectId/" + path + "/:id", save);
  router.delete("/:projectId/" + path + "/:id", write("edit", async (project, session, body, id) => {
    const projectId = project._id;
    const result = await Model.deleteOne({ projectId, _id: id }, { session });
    if (!result.deletedCount) missing();
    if (!entry) await Vote.deleteMany({ projectId, itemId: id }, { session });
    return { deleted: true };
  }));
}

router.use((error, req, res, next) => {
  if (error.code === 11000) return res.status(409).json({ message: "That page address is already taken." });
  if ([400, 404].includes(error.status)) return res.status(error.status).json({ message: error.message });
  res.status(500).json({ message: "Couldn’t update or load the public page. Please try again." });
});
module.exports = router;
