const express = require("express");
const mongoose = require("mongoose");
const Invite = require("../models/Invite");
const Project = require("../models/Project");
const User = require("../models/User");
const { lockOwner } = require("../services/project-lifecycle");
const { roleOf } = require("../services/project-access");
const { consumeLimit } = require("../services/rate-limit");
const router = express.Router();
const missing = res => res.status(404).json({ message: "Invite not found or expired." });

router.use("/:token", async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  await consumeLimit(`invite-open:${req.user.id}`, 30);
  if (!/^[a-f0-9]{64}$/.test(req.params.token)) return missing(res);
  req.inviteFilter = { tokenHash: Invite.hash(req.params.token) };
  req.verifiedEmail = req.auth?.email_verified === true ? req.auth.email?.trim().toLowerCase() : null;
  next();
});

router.get("/:token", async (req, res) => {
  const invite = await Invite.findOne({ ...req.inviteFilter, expiresAt: { $gt: new Date() } }).lean();
  if (!invite) return missing(res);
  const project = await Project.findOne({ _id: invite.projectId, userId: invite.invitedBy }).select("name").lean();
  if (!project) return missing(res);
  const owner = await User.findById(invite.invitedBy).select("displayName").lean();
  res.json({ projectId: project._id, projectName: project.name, role: invite.role,
    invitedBy: owner?.displayName || "Project owner", emailMatches: req.verifiedEmail === invite.email });
});

router.post("/:token/accept", async (req, res) => {
  const result = await mongoose.connection.transaction(async session => {
    const invite = await Invite.findOneAndDelete({ ...req.inviteFilter, expiresAt: { $gt: new Date() } }, { session });
    if (!invite) return null;
    if (req.verifiedEmail !== invite.email) throw Object.assign(new Error("Sign in with the verified email address that received this invite."), { status: 403 });
    // Account deletion must either remove this membership or block its creation.
    await lockOwner(req.user.id, session);
    const project = await Project.findOne({ _id: invite.projectId, userId: invite.invitedBy }).session(session);
    if (!project) return null;
    const existing = roleOf(project, req.user.id);
    if (!existing) {
      if (project.members.length + 1 >= Invite.maxMembers) throw Object.assign(new Error("This project has reached its member limit."), { status: 409 });
      await Project.updateOne({ _id: project._id }, { $push: { members: { userId: req.user.id, role: invite.role } } }, { session });
    }
    // An invite can raise a viewer to editor. It never lowers anyone.
    const raised = existing === "viewer" && invite.role === "editor";
    if (raised) await Project.updateOne({ _id: project._id, "members.userId": req.user._id }, { $set: { "members.$.role": "editor" } }, { session });
    return { projectId: project._id, role: raised ? "editor" : existing || invite.role };
  });
  if (!result) return missing(res);
  res.json(result);
});

router.use((error, req, res, next) => {
  res.status(error.status || 500).json({ message: error.status ? error.message : "Could not load the invite." });
});
module.exports = router;
