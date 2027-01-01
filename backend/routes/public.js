const mongoose = require("mongoose");
const router = require("express").Router();
const Project = require("../models/Project");
const { Page, Entry, Item, Vote } = require("../models/PublicPage");
const { issuesFor, follow, voterHash, validSlug } = require("../services/public-page");
const { consumeLimit } = require("../services/rate-limit");
const { redact } = require("../services/feedback-item");

const missing = res => res.status(404).json({ message: "Page not found." });
function visitor(req) {
  const token = req.get("X-Voter");
  return token && /^[a-zA-Z0-9_-]{32,256}$/.test(token) ? token : null;
}
router.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  await consumeLimit(`public:${req.method}:${req.ip}`, req.method === "POST" ? 60 : 180);
  next();
});

async function boardFor(project, token, session) {
  const issues = issuesFor(project);
  const rows = await Item.find({ projectId: project._id, hidden: false,
    $or: [{ issueId: null }, { issueId: { $in: [...issues.keys()] } }],
  }).sort({ createdAt: -1, _id: -1 }).limit(100).session(session).lean();
  const votes = token && rows.length ? await Vote.find({
    $or: rows.map(row => ({ itemId: row._id, voter: voterHash(row._id, token) })),
  }).select("itemId").session(session).lean() : [];
  const voted = new Set(votes.map(vote => String(vote.itemId)));
  return rows.map(row => {
    const { _id, title, description, state, votes } = follow(row, issues);
    return { id: _id, title, description, state, votes, voted: voted.has(String(_id)) };
  });
}

router.get("/:slug", async (req, res) => {
  const { slug } = req.params;
  if (!validSlug(slug)) return missing(res);
  // Keep visibility, totals and the visitor's vote in the same snapshot.
  const result = await mongoose.connection.transaction(async session => {
    const page = await Page.findOne({ slug, enabled: true }).session(session).lean();
    if (!page) return;
    const project = await Project.findById(page._id).select("name theme appearance +workbenchIssues").session(session).lean();
    if (!project) return;
    const { name, appearance, theme } = project;
    if (appearance?.launcher?.label) appearance.launcher.label = redact(appearance.launcher.label);
    const result = { name: redact(name), tagline: page.tagline, appearance, theme, changelog: null, board: null };
    if (page.changelog) {
      const entries = await Entry.find({ projectId: page._id, status: "published" })
        .sort({ publishedAt: -1, _id: -1 }).limit(50).session(session).lean();
      result.changelog = entries.map(({ _id, title, body, quotes, publishedAt }) => ({ id: _id, title, body, quotes, publishedAt }));
    }
    if (page.board) result.board = await boardFor(project, visitor(req), session);
    return result;
  }, { readConcern: { level: "snapshot" } });
  if (!result) return missing(res);
  res.vary("X-Voter").set("Cache-Control", "private, max-age=15").json(result);
});

router.post("/:slug/items/:id/vote", async (req, res) => {
  const { slug, id } = req.params;
  const token = visitor(req);
  const voted = req.body?.voted;
  if (!validSlug(slug) || !mongoose.isObjectIdOrHexString(id)) return missing(res);
  if (!token || typeof voted !== "boolean") return res.status(400).json({ message: "Provide a visitor token and vote." });
  const result = await mongoose.connection.transaction(async session => {
    const page = await Page.findOne({ slug, enabled: true, board: true }).session(session).lean();
    if (!page) return;
    const projectId = page._id;
    const item = await Item.findOne({ projectId, _id: id, hidden: false }).session(session).lean();
    if (!item) return;
    if (item.issueId) {
      const project = await Project.findById(projectId).select("_id +workbenchIssues").session(session).lean();
      if (!project || !["planned", "in_progress"].includes(follow(item, issuesFor(project))?.state)) return;
    } else if (!["planned", "in_progress"].includes(item.state)) return;
    const key = { itemId: item._id, voter: voterHash(item._id, token) };
    if (Boolean(await Vote.exists(key).session(session)) === voted) return { votes: item.votes, voted };
    // Write the item first. Concurrent changes conflict here and retry before
    // reaching the unique vote index, including two votes by the same visitor.
    const updated = await Item.findByIdAndUpdate(id, { $inc: { votes: voted ? 1 : -1 } }, { session, returnDocument: "after" });
    if (voted) await Vote.create([{ ...key, projectId }], { session });
    else await Vote.deleteOne(key, { session });
    return { votes: updated.votes, voted };
  });
  if (!result) return missing(res);
  res.json(result);
});

router.use((error, req, res, next) => {
  if (error.status === 429) return res.status(429).json({ message: error.message });
  res.status(500).json({ message: "Page unavailable. Please try again." });
});
module.exports = router;
