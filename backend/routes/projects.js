const { accessFilter, listFilter, roleOf } = require("../services/project-access");
const express = require("express");
const router = express.Router();
const Project = require("../models/Project");
const Feedback = require("../models/Feedback");
const { generateForm } = require("../services/form-generation");
const { validateAppearance } = require("../services/project-appearance");
const { validateFields } = require("../services/project-fields");
const lifecycle = require("../services/project-lifecycle");
const retention = require("../services/retention");
const { captureSettings } = require("../services/report-context");
const generationInFlight = new Set();

router.post("/generate-form", async (req, res) => {
  const transcript = req.body?.transcript;
  if (
    typeof transcript !== "string" ||
    !transcript.trim() ||
    transcript.length > 12000
  )
    return res.status(400).json({
      message: "Describe the questions you need in 12,000 characters or fewer.",
    });
  const owner = String(req.user.id);
  if (generationInFlight.has(owner))
    return res
      .status(409)
      .json({ message: "A form is already being generated. Please wait." });
  generationInFlight.add(owner);
  try {
    res.json(await generateForm(transcript.trim()));
  } catch (error) {
    res.status(error.status || 502).json({
      message: error.status
        ? error.message
        : "Could not create the draft. Please try again.",
    });
  } finally {
    generationInFlight.delete(owner);
  }
});

router.post(
  "/transcribe",
  express.raw({ type: ["audio/*", "video/webm", "video/mp4"], limit: "12mb" }),
  async (req, res) => {
    const owner = String(req.user.id);
    if (generationInFlight.has(owner))
      return res
        .status(409)
        .json({
          message: "An AI request is already in progress. Please wait.",
        });
    generationInFlight.add(owner);
    try {
      res.json(
        await require("../services/transcription").transcribeAudio(
          req.body,
          req.headers["content-type"],
          "en",
        ),
      );
    } catch (error) {
      res
        .status(error.status || 502)
        .json({
          message: error.status
            ? error.message
            : "Could not transcribe this recording. Please try again or type your description.",
        });
    } finally {
      generationInFlight.delete(owner);
    }
  },
);
router.use((error, req, res, next) => {
  if (error.type === "entity.too.large")
    return res
      .status(413)
      .json({
        message:
          "This recording is too large. Please record a shorter description.",
      });
  next(error);
});

function projectFor(project, userId) {
  const { members = [], notifications, ...data } = project.toObject ? project.toObject() : project;
  const role = roleOf(project, userId);
  if (role !== "owner") {
    delete data.slackChannelId;
    delete data.slackChannel;
    delete data.slackWorkspace;
  }
  return { ...data, role, memberCount: members.length + 1 };
}

router.post("/", async (req, res) => {
  try {
    const { name, description, fields, theme } = req.body;
    if (req.body.shippingUpdatesEnabled !== undefined && typeof req.body.shippingUpdatesEnabled !== "boolean") return res.status(400).json({ message: "Shipping updates must be enabled or disabled." });
    validateFields(fields);
    const appearance = validateAppearance(req.body.appearance);
    const userId = req.user.id;

    const project = await lifecycle.createProject({
      name,
      description,
      fields,
      theme,
      appearance,
      capture: captureSettings(req.body.capture),
      shippingUpdatesEnabled: req.body.shippingUpdatesEnabled ?? true,
      userId,
    });

    res.status(201).json(projectFor(project, req.user.id));
  } catch (error) {
    res.status(error.status || 500).json({
      message: error.status ? error.message : "Error creating project",
    });
  }
});

// Get all projects for user
router.get("/", async (req, res) => {
  try {
    const userId = req.user.id;
    const projects = await Project.find(listFilter(userId)).lean();
    const counts = projects.length
      ? await Feedback.aggregate([
          {
            $match: {
              projectId: { $in: projects.map((project) => project._id) },
            },
          },
          { $group: { _id: "$projectId", count: { $sum: 1 } } },
        ])
      : [];
    const countByProject = new Map(
      counts.map((entry) => [String(entry._id), entry.count]),
    );
    res.json(
      projects.map((project) => ({
        ...projectFor(project, userId),
        feedbackCount: countByProject.get(String(project._id)) || 0,
      })),
    );
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching projects" });
  }
});

// Keys grant submission access only. Keep a digest for auth and encrypted owner retrieval.
router.get("/:id/submission-key", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const project = await Project.findOne(accessFilter(req.user.id, req.params.id, "own")).select("+submissionKeyEncrypted +submissionKeyHash");
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.json({ key: project.submissionKeyEncrypted ? require("../services/secret-storage").decrypt(project.submissionKeyEncrypted) : "", legacy: !!project.submissionKeyHash && !project.submissionKeyEncrypted });
  } catch { res.status(500).json({ message: "Could not retrieve submission key." }); }
});
router.post("/:id/submission-key", async (req, res) => {
  try {
    const { randomBytes, createHash } = require("node:crypto");
    const key = `uf_${randomBytes(32).toString("hex")}`;
    const project = await Project.findOneAndUpdate(accessFilter(req.user.id, req.params.id, "own"), { $set: { submissionKeyHash: createHash("sha256").update(key).digest("hex"), submissionKeyEncrypted: require("../services/secret-storage").encrypt(key) } }, { returnDocument: "after" });
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.set("Cache-Control", "no-store");
    res.json({ key });
  } catch { res.status(500).json({ message: "Could not create submission key." }); }
});
router.delete("/:id/submission-key", async (req, res) => {
  try {
    const project = await Project.findOneAndUpdate(accessFilter(req.user.id, req.params.id, "own"), { $unset: { submissionKeyHash: 1, submissionKeyEncrypted: 1 } });
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.json({ message: "Submission key revoked." });
  } catch { res.status(500).json({ message: "Could not revoke submission key." }); }
});

// How long responses are kept. Only the owner can choose, because shortening it deletes for good.
router.get("/:id/retention", async (req, res) => {
  const days = Number(req.query.days);
  if (!retention.periods.includes(days)) return res.status(400).json({ message: "Choose one of the listed periods." });
  try {
    const project = await Project.findOne(accessFilter(req.user.id, req.params.id, "own")).select("_id").lean();
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.set("Cache-Control", "no-store").json(await retention.expired(project._id, days));
  } catch { res.status(500).json({ message: "Could not check older responses." }); }
});
router.put("/:id/retention", async (req, res) => {
  const days = req.body?.days;
  if (days !== null && !retention.periods.includes(days)) return res.status(400).json({ message: "Choose one of the listed periods." });
  let project;
  try {
    project = await Project.findOneAndUpdate(accessFilter(req.user.id, req.params.id, "own"),
      days ? { $set: { retentionDays: days } } : { $unset: { retentionDays: 1 } }, { returnDocument: "after" });
  } catch { return res.status(500).json({ message: "Could not save how long responses are kept." }); }
  if (!project) return res.status(404).json({ message: "Project not found" });
  // The choice is saved by now. If clearing stops partway, the hourly run finishes it.
  const deleted = days ? await retention.expireResponses(project._id).catch(() => null) : 0;
  res.json({ retentionDays: days, deleted });
});

// Get single project
router.get("/:id", async (req, res) => {
  try {
    res.header("Content-Type", "application/json");
    const project = await Project.findOne(accessFilter(req.user.id, req.params.id));
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }
    res.json(projectFor(project, req.user.id));
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching project" });
  }
});

// Update project
router.put("/:id", async (req, res) => {
  try {
    const { name, description, fields, theme } = req.body;
    if (req.body.shippingUpdatesEnabled !== undefined && typeof req.body.shippingUpdatesEnabled !== "boolean") return res.status(400).json({ message: "Shipping updates must be enabled or disabled." });
    validateFields(fields);
    const appearance = validateAppearance(req.body.appearance);
    const filter = accessFilter(req.user.id, req.params.id, "edit");
    // Form saves include the current email setting even when it was not changed.
    if (req.body.shippingUpdatesEnabled !== undefined) {
      const unchanged = req.body.shippingUpdatesEnabled ? true : { $ne: true };
      filter.$and = [{ $or: [{ userId: req.user.id }, { shippingUpdatesEnabled: unchanged }] }];
    }
    const project = await Project.findOneAndUpdate(
      filter,
      {
        name,
        description,
        fields,
        theme,
        ...Object.fromEntries(Object.entries(captureSettings(req.body.capture)).map(([key, flag]) => [`capture.${key}`, flag])),
        ...(appearance ? { appearance } : {}),
        ...(req.body.shippingUpdatesEnabled !== undefined ? { shippingUpdatesEnabled: req.body.shippingUpdatesEnabled } : {}),
      },
      { returnDocument: "after", runValidators: true },
    );
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.json(projectFor(project, req.user.id));
  } catch (error) {
    res.status(error.status || 500).json({
      message: error.status ? error.message : "Error updating project",
    });
  }
});

// Delete project
router.delete("/:id", async (req, res) => {
  try {
    const deleted = await lifecycle.deleteProject(accessFilter(req.user.id, req.params.id, "own"));
    if (!deleted) return res.status(404).json({ message: "Project not found" });
    res.json({ message: "Project deleted successfully" });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error deleting project" });
  }
});

module.exports = router;
