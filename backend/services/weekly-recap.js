const Feedback = require("../models/Feedback");
const { filters } = require("./project-health");
const { mainMessage } = require("./feedback-item");

const day = 86400000;
const week = 7 * day;
function nextRecap(weekday, now = new Date()) {
  const next = new Date(now);
  next.setUTCHours(9, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + (weekday - next.getUTCDay() + 7) % 7);
  return next > now ? next : new Date(+next + week);
}

async function weeklyRecap(project, to = new Date()) {
  const from = new Date(+to - week);
  const recent = key => ({ $and: [{ $gt: [key, from] }, { $lte: [key, to] }] });
  const waiting = { $eq: [{ $ifNull: ["$outcome", null] }, null] };
  const count = condition => ({ $sum: { $cond: [condition, 1, 0] } });
  // History retains fixes and verdicts even after a reporter reopens a report.
  // Older reports may only have the current decision and verdict.
  const activity = (event, fallback) => count({ $or: [
    { $in: [event, "$recent.event"] }, fallback,
  ] });
  const answered = state => activity(state, { $and: [recent("$outcome.decidedAt"), { $eq: ["$outcome.state", state] }] });
  const verdict = (event, answer) => activity(event, { $and: [recent("$verdict.at"), { $eq: ["$verdict.answer", answer] }] });
  const [result] = await Feedback.aggregate([
    { $match: { projectId: project._id, timestamp: { $lte: to } } },
    { $facet: {
      counts: [
        { $set: { recent: { $filter: { input: { $ifNull: ["$history", []] }, cond: recent("$$this.at") } } } },
        { $group: {
          _id: null, received: count(recent("$timestamp")),
          fixed: answered("fixed"), planned: answered("planned"), declined: answered("declined"),
          waiting: count(waiting), oldest: { $min: { $cond: [waiting, "$timestamp", null] } },
          confirmed: verdict("confirmed", "yes"), denied: verdict("denied", "no"),
          overdue: count(filters(to).overdue),
        } },
      ],
      highlights: [
        { $match: { $or: [{ timestamp: { $gt: from } }, { outcome: null }, { "outcome.decidedAt": { $gt: from, $lte: to } }] } },
        { $sort: { timestamp: -1, _id: -1 } }, { $limit: 3 }, { $project: { formAnswers: 1, "outcome.state": 1 } },
      ],
    } },
  ]);
  const { received = 0, fixed = 0, planned = 0, declined = 0, waiting: pending = 0,
    oldest, confirmed = 0, denied = 0, overdue = 0 } = result.counts[0] || {};
  const highlights = result.highlights.map(row => ({
    text: mainMessage(project.fields, row.formAnswers || {}).slice(0, 240), state: row.outcome?.state || "open",
  })).filter(item => item.text);
  return { from, to, received, answered: { fixed, planned, declined }, waiting: pending,
    oldestWaitingDays: oldest ? Math.floor((to - oldest) / day) : 0, confirmed, denied, overdue, highlights };
}

function recapSummary(data) {
  const { fixed, planned, declined } = data.answered;
  return {
    tldr: [
      `Answered: ${fixed} fixed, ${planned} planned, ${declined} declined.`,
      `Waiting: ${data.waiting}.` + (data.waiting ? ` Oldest: ${data.oldestWaitingDays} days.` : ""),
      `Reporters confirmed ${data.confirmed} fixes and said ${data.denied} still failed.`,
      `Overdue promises: ${data.overdue}.`,
    ].join("\n"),
    features: data.highlights.map(item => `${item.state} · ${item.text}`),
  };
}

module.exports = { weeklyRecap, nextRecap, recapSummary, week };
