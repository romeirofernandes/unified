const mongoose = require("mongoose");

const outcomeSchema = new mongoose.Schema({
  state: { type: String, enum: ["planned", "fixed", "declined"], required: true },
  note: { type: String, maxlength: 1000, default: "" },
  owner: { type: String, maxlength: 80, default: "" },
  decidedAt: { type: Date, required: true },
  notifiedAt: { type: Date, default: null },
}, { _id: false });

const feedbackSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    required: true,
  },
  formAnswers: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    required: true,
  },
  subscriptionEmail: { type: String, select: false },
  issueIds: [{ type: mongoose.Schema.Types.ObjectId }],
  shippedIssueIds: [{ type: mongoose.Schema.Types.ObjectId }],
  outcome: outcomeSchema,
  // Keep the choice when reopening removes the outcome. Missing means untouched.
  outcomeNotify: { type: Boolean, select: false },
  shippingClaims: { type: [String], select: false, default: undefined },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

// Newly created documents have not gone through a select:false projection.
feedbackSchema.set("toJSON", { transform(doc, result) {
  delete result.subscriptionEmail;
  delete result.shippingClaims;
  delete result.outcomeNotify;
  return result;
} });

feedbackSchema.index({ projectId: 1, timestamp: -1 });
feedbackSchema.index({ projectId: 1, "outcome.state": 1, timestamp: 1, _id: 1 });
feedbackSchema.index({ projectId: 1, "outcome.state": 1, "outcome.decidedAt": -1, _id: -1 });
feedbackSchema.index({ projectId: 1, "outcome.decidedAt": -1, _id: -1 });

module.exports = mongoose.model("Feedback", feedbackSchema);
