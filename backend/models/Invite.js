const mongoose = require("mongoose");
const { createHash } = require("node:crypto");

const schema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  role: { type: String, enum: ["editor", "viewer"], required: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  createdAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
schema.index({ projectId: 1, email: 1 }, { unique: true });
schema.statics.hash = token => createHash("sha256").update(token).digest("hex");
schema.statics.maxMembers = 50;
schema.statics.maxPending = 50;
module.exports = mongoose.model("Invite", schema);
