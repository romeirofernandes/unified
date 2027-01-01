const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  _id: String,
  projectId: { type: mongoose.Schema.Types.ObjectId, index: true },
  connection: String,
  event: mongoose.Schema.Types.Mixed,
  attempts: { type: Number, default: 0 },
  nextRunAt: { type: Date, default: Date.now },
  lockToken: String,
  expiresAt: { type: Date, expires: 0, default: () => new Date(Date.now() + 7 * 86400000) },
});
schema.index({ nextRunAt: 1 });
module.exports = mongoose.model("WebhookDelivery", schema);
