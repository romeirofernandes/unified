const mongoose = require("mongoose");
const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema({
  projectId: { type: ObjectId, ref: "Project", required: true },
  createdBy: { type: ObjectId, ref: "User", required: true },
  hash: { type: String, required: true, unique: true, select: false },
  name: { type: String, required: true, maxlength: 80 },
  scope: { type: String, required: true, enum: ["read", "write"] },
  createdAt: { type: Date, default: Date.now },
  lastUsedAt: { type: Date, default: null },
  slot: { type: Number, required: true, min: 0, max: 9 },
});

// Concurrent creates cannot claim the same place in the project's quota.
schema.index({ projectId: 1, slot: 1 }, { unique: true });
module.exports = mongoose.model("ApiToken", schema);
