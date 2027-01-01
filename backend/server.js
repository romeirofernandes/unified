const express = require("express");
const cors = require("cors");
require("dotenv").config();
const connectDB = require("./config/db");
const authRoutes = require("./routes/auth");
const projectRoutes = require("./routes/projects");
const feedbackRoutes = require("./routes/feedback");
const authMiddleware = require("./middleware/auth");

const app = express();
const proxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 3) throw new Error("TRUST_PROXY_HOPS must be 0 through 3.");
app.set("trust proxy", proxyHops);
const PORT = process.env.PORT || 8000;

connectDB().then(() => {
  require("./services/digest-worker").startDigestWorker();
  require("./services/recap-worker").startRecapWorker();
  require("./services/webhook-worker").startWebhookWorker();
  require("./services/feedback-subscriptions").startShippingWorker();
  require("./services/promise-worker").startPromiseWorker();
  require("./services/pr-workflow").startPullRequestWorker();
  require("./services/retention").startRetentionWorker();
});

app.use("/health", require("./routes/health"));
app.use(cors(require("./config/cors")));
app.post("/api/github/webhook", express.raw({ type: "application/json", limit: "2mb" }), require("./routes/github-webhook").createWebhook());
// Base64 for a 1 MiB image plus the usual form body.
app.post(["/api/widget/:projectId", "/api/submissions/:projectId"], express.json({ limit: "1500kb" }), (error, req, res, next) => {
  if (error.status === 413) return res.status(413).json({ message: "Submission too large. Use a screenshot under 1 MB or remove it." });
  if (error.status === 400) return res.status(400).json({ message: "Invalid submission JSON." });
  next(error);
});
app.use("/api/mcp", require("./routes/mcp"));
app.use(express.json());

// Routes

app.use("/api/widget", require("./routes/widget"));
app.use("/api/submissions", require("./routes/submissions"));
app.use("/api/auth", authRoutes);
app.use("/api/reports", require("./routes/reports"));
app.use("/api/v1", require("./routes/api-v1"));
app.use("/api/invites", authMiddleware, require("./routes/invites"));
app.use("/api/members", authMiddleware, require("./routes/members"));
app.use("/api/insights", authMiddleware, require("./routes/insights"));
app.use("/api/context", authMiddleware, require("./routes/context"));
app.use("/api/tokens", authMiddleware, require("./routes/tokens"));
app.use("/api/slack", require("./routes/slack"));
app.use("/api/github", require("./routes/github"));
app.use("/api/pull-requests", authMiddleware, require("./routes/pull-requests"));
app.use("/api/integrations", authMiddleware, require("./routes/integrations"));
app.use("/api/public", require("./routes/public"));
app.use("/api/public-page", authMiddleware, require("./routes/public-page"));
app.use("/api/workbench", authMiddleware, require("./routes/workbench"));
app.use("/api/projects", authMiddleware, projectRoutes);
app.use("/api/outcomes", authMiddleware, require("./routes/outcomes"));
app.use("/api/feedback", authMiddleware, feedbackRoutes);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
