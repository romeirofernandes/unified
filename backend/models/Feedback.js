const mongoose = require("mongoose");

const outcomeSchema = new mongoose.Schema({
  state: { type: String, enum: ["planned", "fixed", "declined"], required: true },
  note: { type: String, maxlength: 1000, default: "" },
  owner: { type: String, maxlength: 80, default: "" },
  decidedAt: { type: Date, required: true },
  notifiedAt: { type: Date, default: null },
  // A planned answer can carry a date. The person who reported it sees it too.
  dueAt: { type: Date, default: undefined },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: undefined },
}, { _id: false });

// What the reporter said when asked whether the fix worked.
const verdictSchema = new mongoose.Schema({
  answer: { type: String, enum: ["yes", "no"], required: true },
  note: { type: String, maxlength: 1000, default: "" },
  at: { type: Date, required: true },
}, { _id: false });

// An answer suggested over the API. Nothing is sent until a person accepts it.
const proposalSchema = new mongoose.Schema({
  state: { type: String, enum: ["planned", "fixed", "declined"], required: true },
  note: { type: String, maxlength: 1000, default: "" },
  by: { type: String, maxlength: 80, default: "" },
  at: { type: Date, required: true },
}, { _id: false });

const historySchema = new mongoose.Schema({
  event: { type: String, enum: ["planned", "fixed", "declined", "reopened", "confirmed", "denied"], required: true },
  note: { type: String, maxlength: 1000, default: "" },
  at: { type: Date, required: true },
}, { _id: false });

const contextSchema = new mongoose.Schema({
  page: { type: String, maxlength: 500 },
  browser: { type: String, maxlength: 120 },
  system: { type: String, maxlength: 120 },
  viewport: { type: String, maxlength: 20 },
  language: { type: String, maxlength: 35 },
  appVersion: { type: String, maxlength: 80 },
  errors: { type: [new mongoose.Schema({ message: { type: String, maxlength: 300 }, at: Date }, { _id: false })], default: undefined },
}, { _id: false, suppressReservedKeysWarning: true });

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
  verdict: verdictSchema,
  proposal: proposalSchema,
  history: { type: [historySchema], default: undefined },
  // How many times a fix has been announced, so a second fix can be announced again.
  fixRound: { type: Number, default: 0 },
  pins: [{
    note: String, selector: String, component: String, element: String, text: String, page: String,
    rect: { x: Number, y: Number, width: Number, height: Number },
    viewport: { width: Number, height: Number },
  }],
  context: contextSchema,
  hasScreenshot: { type: Boolean, default: undefined },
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
