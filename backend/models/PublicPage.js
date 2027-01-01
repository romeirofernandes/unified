const mongoose = require("mongoose");
const { ObjectId } = mongoose.Schema.Types;

const Page = mongoose.model("PublicPage", new mongoose.Schema({
  _id: ObjectId, // Project id
  slug: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: false },
  tagline: { type: String, default: "" },
  changelog: { type: Boolean, default: true },
  board: { type: Boolean, default: true },
}));

const content = {
  projectId: { type: ObjectId, required: true },
  issueId: { type: ObjectId, default: null },
  createdAt: { type: Date, default: Date.now },
  title: { type: String, required: true },
};
const entry = new mongoose.Schema({
  ...content,
  body: { type: String, default: "" },
  quotes: [String],
  status: { type: String, enum: ["draft", "published"], default: "draft" },
  publishedAt: { type: Date, default: null },
});
entry.index({ projectId: 1, status: 1, publishedAt: -1, _id: -1 });

const item = new mongoose.Schema({
  ...content,
  description: { type: String, default: "" },
  state: { type: String, enum: ["planned", "in_progress", "shipped"], default: "planned" },
  votes: { type: Number, default: 0 },
  hidden: { type: Boolean, default: true },
});
item.index({ projectId: 1, hidden: 1, createdAt: -1, _id: -1 });

const vote = new mongoose.Schema({
  projectId: { type: ObjectId, required: true, index: true },
  itemId: { type: ObjectId, required: true },
  voter: { type: String, required: true },
}, { versionKey: false });
vote.index({ itemId: 1, voter: 1 }, { unique: true });

module.exports = {
  Page, Entry: mongoose.model("ChangelogEntry", entry),
  Item: mongoose.model("BoardItem", item), Vote: mongoose.model("BoardVote", vote),
};
