const { accessFilter, roleOf } = require("../services/project-access");
const { createHash } = require("node:crypto");
const express = require("express");
const mongoose = require("mongoose");
const Project = require("../models/Project");
const Connection = require("../models/PullRequestConnection");
const Run = require("../models/PullRequestRun");
const Blob = require("../models/RepositoryBlob");
const Access = require("../models/GitHubAccess");
const RateBucket = require("../models/RateBucket");
const github = require("../services/pr-github");
const workflow = require("../services/pr-workflow");
const { notificationState } = require("../services/pr-notifications");
const { consumeLimit } = require("../services/rate-limit");
const { fail, repositoryName, fingerprint, sensitive } = require("../services/pr-policy");
function createRouter(overrides = {}) {
  const d = { Project, Connection, Run, Blob, Access, github, workflow, ...overrides };
  const router = express.Router();
  router.param("projectId", async (req, res, next, id) => {
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid project." });
    try {
      const need = ["GET", "HEAD"].includes(req.method) ? "view" : req.route.path.includes("/runs") ? "edit" : "own";
      req.project = await d.Project.findOne(accessFilter(req.user.id, id, need)).select("+workbenchIssues").lean();
      if (!req.project) return res.status(404).json({ message: "Project not found." });
      next();
    } catch { res.status(503).json({ message: "Could not load the project." }); }
  });
  router.param("runId", async (req, res, next, id) => {
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid run." });
    try {
      req.run = await d.Run.findOne({ _id: id, projectId: req.project._id, userId: req.project.userId }).lean();
      if (!req.run) return res.status(404).json({ message: "Run not found." });
      next();
    } catch { res.status(503).json({ message: "Could not load the run." }); }
  });
  const handler = action => async (req, res) => { try { await action(req, res); } catch (error) { res.status(error.code === 11000 ? 409 : error.status || 502).json({ message: error.code === 11000 ? "This project already has an active run. Wait for it to finish." : error.status ? error.message : "Could not complete this operation. Please try again." }); } };
  const owner = req => ({ projectId: req.project._id, userId: req.project.userId });
  async function idle(req) { if (await d.Run.exists({ ...owner(req), active: true })) throw fail("Wait for the active run before changing this connection.", 409); }
  async function repositories(req) {
    const [access, saved] = await Promise.all([d.Access.findOne({ userId: req.user.id, expiresAt: { $gt: new Date() } }).lean(), d.Connection.find({ userId: req.user.id, connectedAt: { $exists: true } }).lean()]);
    return [...new Map([...saved, ...(access?.repositories || [])].map(item => [item.repositoryId, { repository: item.repository, repositoryId: item.repositoryId, installationId: item.installationId, defaultBranch: item.defaultBranch, personal: !!item.personal }])).values()];
  }
  const shown = items => items.map(({ repository, repositoryId }) => ({ repository, repositoryId }));
  // Deleting a run must not hand back the assessment it already used.
  const deletedRuns = req => createHash("sha256").update(`pr-deleted:${req.project._id}`).digest("hex");
  router.get("/:projectId", handler(async (req, res) => {
    const isOwner = roleOf(req.project, req.user.id) === "owner";
    const [connection, runs, available] = await Promise.all([d.Connection.findOne(owner(req)).select("+pendingRepository").lean(), d.Run.find(owner(req)).sort({ createdAt: -1 }).limit(30).select("-patch -events -files").lean(), isOwner ? repositories(req) : []]);
    res.json({ configured: d.github.configured(), installUrl: isOwner && d.github.configured() ? `https://github.com/apps/${encodeURIComponent(process.env.GITHUB_APP_SLUG)}/installations/new` : null,
      repositories: shown(available), setupRepository: isOwner && connection?.pendingRepository || "", connection: connection?.connectedAt ? { repository: connection.repository, defaultBranch: connection.defaultBranch, requiredCheck: connection.requiredCheck || "", connectedAt: connection.connectedAt } : null, runs: runs.map(run => ({ repairs: [], ...run })) });
  }));
  router.post("/:projectId/connect", handler(async (req, res) => {
    await idle(req);
    const repository = req.body?.repository ? repositoryName(req.body.repository) : "";
    const { state, url } = d.github.authorization();
    await d.Connection.updateOne(owner(req), { $set: { userId: req.user.id, stateHash: d.github.stateHash(state), stateUntil: new Date(Date.now() + 10 * 60000), pendingRepository: repository, pendingCheck: "" }, $unset: { returnStateHash: 1, returnStateUntil: 1, returnStateResult: 1 } }, { upsert: true });
    res.json({ url });
  }));
  // Reads the list again for the person's own GitHub account. Anywhere else, only signing in to GitHub shows what they can reach.
  router.post("/:projectId/repositories", handler(async (req, res) => {
    if (!d.github.configured()) throw fail("GitHub App connection is not configured on this server.", 503);
    const own = [...new Set((await repositories(req)).filter(item => item.personal).map(item => item.installationId))].slice(0, 5);
    if (own.length) {
      await consumeLimit(`pr-repositories:${req.user.id}`, 12);
      const before = await d.Access.findOne({ userId: req.user.id }).lean();
      const lists = await Promise.allSettled(own.map(id => d.github.installationRepositories(id)));
      const read = own.filter((id, index) => lists[index].status === "fulfilled");
      if (read.length) {
        const current = before?.expiresAt > new Date();
        const kept = current ? before.repositories.filter(item => !read.includes(item.installationId)) : [];
        const value = { repositories: [...kept, ...lists.flatMap(list => list.value || [])], updatedAt: new Date(), expiresAt: current ? before.expiresAt : new Date(Date.now() + 86400000) };
        // A sign-in that finished meanwhile knows more than this does.
        await d.Access.updateOne({ userId: req.user.id, ...(before && { updatedAt: before.updatedAt }) }, { $set: value }, { upsert: !before }).catch(error => { if (error.code !== 11000) throw error; });
      }
    }
    res.json({ repositories: shown(await repositories(req)) });
  }));
  router.put("/:projectId/connection/repository", handler(async (req, res) => {
    await idle(req);
    const chosen = (await repositories(req)).find(item => item.repositoryId === req.body?.repositoryId);
    if (!chosen) throw fail("Allow this repository on GitHub first, then choose it here.", 403);
    await consumeLimit(`pr-repository:${req.user.id}`, 10);
    const { repo } = await d.github.repositoryClient(chosen);
    const value = { ...chosen, defaultBranch: repo?.default_branch || chosen.defaultBranch, requiredCheck: "", connectedAt: new Date() };
    const connection = await mongoose.connection.transaction(async session => {
      const project = await d.Project.findOneAndUpdate(accessFilter(req.user.id, req.project._id, "own"), { $inc: { writeVersion: 1 } }, { session });
      if (!project) throw fail("Project not found.", 404);
      return d.Connection.findOneAndUpdate(owner(req), { $set: value }, { returnDocument: "after", upsert: true, session });
    });
    res.json({ repository: connection.repository });
  }));
  // A fix is only proven by a check that already runs on the default branch.
  router.get("/:projectId/checks", handler(async (req, res) => {
    const connection = roleOf(req.project, req.user.id) === "owner" && await d.Connection.findOne({ ...owner(req), connectedAt: { $exists: true } }).lean();
    if (!connection) throw fail("Connect a GitHub repository first.", 404);
    await consumeLimit(`pr-checks:${req.user.id}`, 20);
    const { api } = await d.github.repositoryClient(connection);
    const commit = `/commits/${encodeURIComponent(connection.defaultBranch)}`;
    const [runs, statuses] = await Promise.all([api(`${commit}/check-runs?per_page=100&filter=latest`).catch(() => null), api(`${commit}/status?per_page=100`).catch(() => null)]);
    if (!runs && !statuses) throw fail("Could not read the checks on GitHub. Try again.", 502);
    const names = [...(runs?.check_runs || []).map(check => check.name), ...(statuses?.statuses || []).map(status => status.context)];
    res.json({ checks: [...new Set(names.filter(name => typeof name === "string" && name && name.length <= 200))].sort() });
  }));
  router.put("/:projectId/connection/check", handler(async (req, res) => {
    const name = req.body?.requiredCheck;
    if (typeof name !== "string" || name.length > 200) throw fail("Choose a check.", 400);
    const saved = await d.Connection.updateOne({ ...owner(req), connectedAt: { $exists: true } }, { $set: { requiredCheck: name.trim() } });
    if (!saved.matchedCount) throw fail("Connect a GitHub repository first.", 404);
    res.json({ requiredCheck: name.trim() });
  }));
  router.delete("/:projectId/connection", handler(async (req, res) => {
    await idle(req);
    await d.Connection.deleteOne(owner(req));
    await d.Blob.deleteMany({ projectId: req.project._id });
    res.json({ disconnected: true });
  }));
  router.post("/:projectId/runs", handler(async (req, res) => {
    const issue = req.project.workbenchIssues.find(item => String(item._id) === req.body?.issueId && !item.deleted && item.status !== "done");
    const acceptance = req.body?.acceptance;
    if (!issue) throw fail("Choose an open workbench issue.", 400);
    if (typeof acceptance !== "string" || acceptance.trim().length < 20 || acceptance.length > 4000) throw fail("Describe the expected behavior and how to verify it in 20–4,000 characters.", 400);
    if (sensitive(`${issue.title}\n${issue.description}\n${acceptance}`)) throw fail("Remove credentials from the issue and acceptance criteria first.", 400);
    if (!d.github.configured()) throw fail("GitHub App connection is not configured on this server.", 503);
    const connection = await d.Connection.findOne({ ...owner(req), connectedAt: { $exists: true } }).lean();
    if (!connection) throw fail("Connect a GitHub repository first.", 409);
    if (await d.Run.exists({ ...owner(req), issueId: issue._id, branch: { $exists: true }, status: { $nin: ["closed", "shipped", "cancelled"] } })) throw fail("This issue already has a branch or PR. Refresh its status and resolve it before starting another run.", 409);
    // Bound inference spending per project as well as excluding concurrent jobs.
    const [recent, deleted] = await Promise.all([d.Run.countDocuments({ ...owner(req), createdAt: { $gt: new Date(Date.now() - 3600000) } }), RateBucket.findOne({ _id: deletedRuns(req), expiresAt: { $gt: new Date() } }).lean()]);
    if (recent + (deleted?.count || 0) >= 10) throw fail("This project reached its 10-assessments-per-hour limit. Try again later.", 429);
    await d.Run.init();
    // Share the project's write lock with account/project deletion so a deleted project cannot leave a new job behind.
    const run = await mongoose.connection.transaction(async session => {
      const current = await d.Project.findOneAndUpdate({ ...accessFilter(req.user.id, req.project._id, "edit"), workbenchIssues: { $elemMatch: { _id: issue._id, title: issue.title, description: issue.description, deleted: false, status: { $ne: "done" } } } }, { $inc: { writeVersion: 1 } }, { session });
      if (!current) throw fail("The issue changed or the project was removed. Reload and try again.", 409);
      const [created] = await d.Run.create([{ ...owner(req), issueId: issue._id, issue: { title: issue.title, description: issue.description || "", fingerprint: fingerprint(issue) }, acceptance: acceptance.trim(), repository: connection.repository, repositoryId: connection.repositoryId, installationId: connection.installationId, baseBranch: connection.defaultBranch, requiredCheck: "", model: process.env.GROQ_MODEL || "qwen/qwen3.8-27b", status: "queued", active: true, events: [{ at: new Date(), status: "queued", stage: "scope", message: "Assessment queued." }] }], { session });
      return created;
    });
    res.status(202).json({ _id: run._id });
  }));
  router.get("/:projectId/runs/:runId/events", (req, res) => require("../services/pr-live").streamRun(req, res, d.Run));
  router.get("/:projectId/runs/:runId", handler(async (req, res) => res.json({ steps: [], size: "small", repairs: [], ...req.run, evidence: await require("../services/pr-evidence").runEvidence(req.run, req.project), notification: await notificationState(req.run, req.project), shippingUpdatesEnabled: !!req.project.shippingUpdatesEnabled })));
  router.post("/:projectId/runs/:runId/attempt", handler(async (req, res) => {
    const issue = req.project.workbenchIssues.find(item => String(item._id) === String(req.run.issueId) && !item.deleted && item.status !== "done");
    if (!issue || fingerprint(issue) !== req.run.issue.fingerprint) throw fail("The issue changed. Start a fresh assessment.", 409);
    if (await d.Run.exists({ ...owner(req), issueId: issue._id, _id: { $ne: req.run._id }, branch: { $exists: true }, status: { $nin: ["closed", "shipped", "cancelled"] } })) throw fail("Another run already has a branch for this issue.", 409);
    await mongoose.connection.transaction(async session => {
      const result = await d.Run.updateOne({ _id: req.run._id, ...owner(req), status: "eligible", active: false }, { $set: { status: "queued_fix", active: true, message: "Fix queued.", workbenchManaged: issue.status === "todo", workbenchPreviousStatus: issue.status }, $push: { events: { at: new Date(), status: "queued_fix", stage: "patch", message: "Fix requested. Workbench issue moved to In progress." } } }, { session });
      if (!result.matchedCount) throw fail("Only an eligible assessment can be attempted once.", 409);
      const project = await d.Project.updateOne({ ...accessFilter(req.user.id, req.project._id, "edit"), workbenchIssues: { $elemMatch: { _id: issue._id, deleted: false, title: issue.title, status: issue.status } } }, { $set: { "workbenchIssues.$[issue].status": "in_progress" } }, { session, arrayFilters: [{ "issue._id": issue._id }] });
      if (!project.matchedCount) throw fail("The issue changed. Reload the workbench before attempting it.", 409);
    });
    res.status(202).json({ queued: true });
  }));
  router.post("/:projectId/runs/:runId/retry", handler(async (req, res) => {
    const run = req.run;
    if (!["failed", "not_suitable"].includes(run.status) || run.branch) throw fail("Only an unpublished run that stopped can be retried.", 409);
    const issue = req.project.workbenchIssues.find(item => String(item._id) === String(run.issueId) && !item.deleted && item.status !== "done");
    if (!issue || fingerprint(issue) !== run.issue.fingerprint) throw fail("The issue changed. Start a fresh assessment.", 409);
    if (await d.Run.exists({ ...owner(req), issueId: issue._id, _id: { $ne: run._id }, branch: { $exists: true }, status: { $nin: ["closed", "shipped", "cancelled"] } })) throw fail("Another run already has a branch for this issue.", 409);
    // The question stays with its answer, so the next assessment reads both.
    let acceptance = run.acceptance;
    if (req.body?.answer !== undefined) {
      const answer = req.body.answer;
      if (typeof answer !== "string" || !answer.trim() || answer.length > 1000) throw fail("Write an answer of up to 1,000 characters.", 400);
      if (sensitive(answer)) throw fail("Remove credentials from your answer first.", 400);
      acceptance = [run.acceptance, [run.assessment?.question, answer.trim()].filter(Boolean).join(" ")].join("\n\n");
      if (acceptance.length > 4000) throw fail("This run has too much detail already. Start a new fix with a shorter expected result.", 400);
    }
    await consumeLimit(`pr-retry:${req.user.id}`, 6);
    // A plan whose correction was also turned down needs a new plan, not the same review again.
    const spent = run.steps?.at(-1)?.title === workflow.finalStep && run.steps.every(step => step.status === "complete");
    if (run.status === "failed" && acceptance === run.acceptance && run.size === "large" && run.steps?.length && !spent) {
      await mongoose.connection.transaction(async session => {
        const result = await d.Run.updateOne({ _id: run._id, ...owner(req), status: "failed", active: false, branch: { $exists: false }, updatedAt: run.updatedAt }, {
          $set: { status: "queued_fix", active: true, failedStage: "", message: "Resuming the saved plan.", workbenchManaged: issue.status === "todo", workbenchPreviousStatus: issue.status },
          $unset: { leaseToken: 1, leaseUntil: 1, resumeAt: 1 },
          $push: { events: { at: new Date(), status: "queued_fix", stage: "patch", message: "Retry requested. Resuming the saved plan." } },
        }, { session });
        if (!result.matchedCount) throw fail("This run changed. Reload and try again.", 409);
        const project = await d.Project.updateOne({ ...accessFilter(req.user.id, req.project._id, "edit"), workbenchIssues: { $elemMatch: {
          _id: issue._id, deleted: false, title: issue.title, description: issue.description, status: issue.status,
        } } }, { $set: { "workbenchIssues.$[issue].status": "in_progress" } }, { session, arrayFilters: [{ "issue._id": issue._id }] });
        if (!project.matchedCount) throw fail("The issue changed. Reload the workbench before retrying.", 409);
      });
      return res.status(202).json({ queued: true });
    }
    // Reassess against the current base so a stale snapshot cannot trap retries.
    const result = await d.Run.updateOne({ _id: run._id, ...owner(req), status: run.status, active: false, branch: { $exists: false } }, {
      $set: { acceptance, status: "queued", active: true, message: "Retry queued. Checking the latest source.", failedStage: "", workbenchManaged: false },
      $unset: { leaseToken: 1, leaseUntil: 1, steps: 1, size: 1, progress: 1, resumeAt: 1, assessment: 1, review: 1, patch: 1, baseSha: 1, baseTree: 1, files: 1 },
      $push: { events: { at: new Date(), status: "queued", stage: "scope", message: "Retry requested. Checking the latest source before preparing a fix." } },
    });
    if (!result.matchedCount) throw fail("This run changed. Reload and try again.", 409);
    res.status(202).json({ queued: true });
  }));
  router.post("/:projectId/runs/:runId/cancel", handler(async (req, res) => {
    // Publishing cannot be interrupted between its external branch and PR writes.
    const result = await d.Run.updateOne({ _id: req.run._id, ...owner(req), status: { $in: ["queued", "assessing", "eligible", "queued_fix", "generating"] } }, { $set: { status: "cancelled", active: false, failedStage: ["queued_fix", "generating"].includes(req.run.status) ? "patch" : "scope", message: "Run cancelled." }, $unset: { leaseToken: 1, leaseUntil: 1 }, $push: { events: { at: new Date(), status: "cancelled", stage: ["queued_fix", "generating"].includes(req.run.status) ? "patch" : "scope", message: "Run cancelled." } } });
    if (!result.matchedCount) throw fail("This run cannot be cancelled now. Published PRs must be closed on GitHub.", 409);
    await workflow.restoreWorkbench(req.run);
    res.json({ cancelled: true });
  }));
  // Removes our record only. Branches and pull requests on GitHub and the workbench issue stay as they are.
  router.delete("/:projectId/runs/:runId", handler(async (req, res) => {
    const run = await d.Run.findOneAndDelete({ _id: req.run._id, ...owner(req), active: false }).lean();
    if (!run) throw fail("This run is still working. Cancel it or wait for it to finish, then delete it.", 409);
    if (+run.createdAt > Date.now() - 3600000) await RateBucket.updateOne({ _id: deletedRuns(req) }, { $inc: { count: 1 }, $set: { expiresAt: new Date(Date.now() + 3600000) } }, { upsert: true });
    res.json({ deleted: true });
  }));
  router.post("/:projectId/runs/:runId/refresh", handler(async (req, res) => {
    if (req.run.active || !req.run.branch) throw fail("This run has no published branch to refresh yet.", 409);
    await consumeLimit(`pr-sync:${req.user.id}`, 6);
    await d.workflow.syncRun(req.run._id);
    res.json({ refreshed: true });
  }));
  router.post("/:projectId/runs/:runId/recover", handler(async (req, res) => {
    await consumeLimit(`pr-sync:${req.user.id}`, 6);
    await d.workflow.recoverRun(req.run._id);
    res.json({ recovered: true });
  }));
  router.post("/:projectId/runs/:runId/shipped", handler(async (req, res) => {
    await consumeLimit(`pr-sync:${req.user.id}`, 6);
    await d.workflow.markShipped(req.run);
    res.json({ shipped: true });
  }));
  return router;
}
module.exports = createRouter();
module.exports.createRouter = createRouter;
