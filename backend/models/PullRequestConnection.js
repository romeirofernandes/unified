const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  repository: String,
  repositoryId: Number,
  installationId: Number,
  // The app is installed on this person's own GitHub account, so its list can be read again without them.
  personal: Boolean,
  defaultBranch: String,
  requiredCheck: String,
  connectedAt: Date,
  stateHash: { type: String, select: false },
  stateUntil: { type: Date, select: false },
  returnStateHash: { type: String, select: false },
  returnStateUntil: { type: Date, select: false },
  returnStateResult: { type: String, select: false },
  pendingRepository: { type: String, select: false },
  pendingCheck: { type: String, select: false },
}, { timestamps: true });
schema.index({ stateHash: 1 }, { sparse: true });
schema.index({ returnStateHash: 1 }, { sparse: true });
module.exports = mongoose.model("PullRequestConnection", schema);
