const express = require("express");
const mongoose = require("mongoose");
const { randomBytes } = require("node:crypto");
const Project = require("../models/Project");
const User = require("../models/User");
const Invite = require("../models/Invite");
const { accessFilter, roleOf } = require("../services/project-access");
const { lockOwner } = require("../services/project-lifecycle");
const { consumeLimit } = require("../services/rate-limit");
const { validateSubscription } = require("../services/feedback-subscriptions");
const mail = require("../services/email-transport");
const router = express.Router();
const validRole = role => ["editor", "viewer"].includes(role);
const missing = res => res.status(404).json({ message: "Project or team entry not found." });
const owner = req => accessFilter(req.user.id, req.params.projectId, "own");
const inviteFields = "email role createdAt expiresAt";

router.use("/:projectId", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!mongoose.isObjectIdOrHexString(req.params.projectId)) return missing(res);
  next();
});

router.get("/:projectId", async (req, res) => {
  const project = await Project.findOne(accessFilter(req.user.id, req.params.projectId)).select("userId members createdAt").lean();
  if (!project) return missing(res);
  const role = roleOf(project, req.user.id);
  const team = [{ userId: project.userId, role: "owner", addedAt: project.createdAt }, ...(project.members || [])];
  const users = await User.find({ _id: { $in: team.map(member => member.userId) } }).select("email displayName").lean();
  const byId = new Map(users.map(user => [String(user._id), user]));
  const members = team.map(member => {
    const user = byId.get(String(member.userId));
    return { ...member, name: user?.displayName || "", email: user?.email || "" };
  });
  const invites = role === "owner" ? await Invite.find({ projectId: project._id, expiresAt: { $gt: new Date() } }).select(inviteFields).lean() : [];
  res.json({ role, members, invites });
});

router.post("/:projectId/invites", async (req, res) => {
  if (!await Project.exists(owner(req))) return missing(res);
  await consumeLimit(`invite-send:${req.user.id}`, 10);
  const role = req.body?.role;
  let email;
  try { email = validateSubscription(req.body?.email); } catch {}
  if (!email || !validRole(role)) return res.status(400).json({ message: "Enter a valid email and choose editor or viewer." });
  const token = randomBytes(32).toString("hex");
  const tokenHash = Invite.hash(token);
  const invite = await mongoose.connection.transaction(async session => {
    // Serialize replacements and capacity checks with acceptance and project deletion.
    const project = await Project.findOneAndUpdate(owner(req), { $inc: { writeVersion: 1 } }, { session });
    if (!project) return null;
    await lockOwner(project.userId, session);
    const createdAt = new Date();
    const pending = await Invite.countDocuments({ projectId: project._id, email: { $ne: email }, expiresAt: { $gt: createdAt } }).session(session);
    if (pending >= Invite.maxPending || project.members.length + 1 >= Invite.maxMembers) {
      throw Object.assign(new Error("This project has reached its member or invite limit."), { status: 409 });
    }
    const expiresAt = new Date(createdAt.getTime() + 7 * 86400000);
    return Invite.findOneAndUpdate({ projectId: project._id, email }, {
      $set: { invitedBy: project.userId, tokenHash, role, createdAt, expiresAt },
    }, { session, upsert: true, returnDocument: "after" }).select(inviteFields).lean();
  });
  if (!invite) return missing(res);
  const url = `${(process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "")}/invite/${token}`;
  let emailed = false;
  if (mail.emailReady()) {
    try {
      await mail.sendEmail({ recipient: email, subject: "Join a Unified project", batchId: tokenHash,
        text: `You’ve been invited to join a Unified project as a ${role}. Sign in with this email address to accept within 7 days.\n\n${url}` });
      emailed = true;
    } catch { /* The owner can still share the link. */ }
  }
  res.status(201).json({ invite, url, emailed });
});

router.delete("/:projectId/invites/:inviteId", async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.inviteId) || !await Project.exists(owner(req))) return missing(res);
  const result = await Invite.deleteOne({ _id: req.params.inviteId, projectId: req.params.projectId, invitedBy: req.user.id });
  if (!result.deletedCount) return missing(res);
  res.json({ revoked: true });
});

router.patch("/:projectId/:userId", async (req, res) => {
  const role = req.body?.role;
  if (!validRole(role)) return res.status(400).json({ message: "Choose editor or viewer." });
  const { userId } = req.params;
  if (!mongoose.isObjectIdOrHexString(userId) || userId.toLowerCase() === req.user.id) return missing(res);
  const result = await Project.updateOne({ ...owner(req), "members.userId": userId }, { $set: { "members.$.role": role } });
  if (!result.matchedCount) return missing(res);
  res.json({ role });
});

router.delete("/:projectId/:userId", async (req, res) => {
  const { userId, projectId } = req.params;
  if (!mongoose.isObjectIdOrHexString(userId)) return missing(res);
  const self = userId.toLowerCase() === req.user.id;
  const filter = self ? { ...accessFilter(req.user.id, projectId), userId: { $ne: req.user.id } } : owner(req);
  const result = await Project.updateOne({ ...filter, "members.userId": userId }, { $pull: { members: { userId } } });
  if (!result.modifiedCount) return missing(res);
  res.json({ removed: true });
});

router.use((error, req, res, next) => {
  res.status(error.status || 500).json({ message: error.status ? error.message : "Could not update the team." });
});
module.exports = router;
