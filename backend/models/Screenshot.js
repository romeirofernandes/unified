const mongoose = require("mongoose");

// Reuse the response id so the database enforces one image per response.
const screenshotSchema = new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: "Feedback", required: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  contentType: { type: String, enum: ["image/png", "image/jpeg", "image/webp"], required: true },
  encrypted: { type: String, required: true, select: false },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 90 * 86400000), expires: 0 },
});

module.exports = mongoose.model("Screenshot", screenshotSchema);
