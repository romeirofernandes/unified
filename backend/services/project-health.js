const Feedback = require("../models/Feedback");

const day = 86400000;
const midnight = now => new Date(Math.floor(+now / day) * day);
const count = condition => ({ $sum: { $cond: [condition, 1, 0] } });
const waiting = { $eq: [{ $ifNull: ["$outcome", null] }, null] };
const planned = { $eq: ["$outcome.state", "planned"] };
const due = "$outcome.dueAt";
const decision = "$outcome.decidedAt";

function filters(now) {
  return {
    overdue: { $and: [planned, { $eq: [{ $type: due }, "date"] }, { $lt: [due, midnight(now)] }] },
    confirmed: { $eq: ["$verdict.answer", "yes"] },
    awaiting: { $and: [
      { $eq: ["$outcome.state", "fixed"] },
      { $eq: [{ $type: "$outcome.notifiedAt" }, "date"] },
      { $eq: [{ $ifNull: ["$verdict", null] }, null] },
    ] },
  };
}

function totals(now) {
  const { confirmed, overdue } = filters(now);
  return {
    waiting: count(waiting), oldestWaitingAt: { $min: { $cond: [waiting, "$timestamp", null] } },
    confirmed: count(confirmed), overdue: count(overdue),
  };
}

async function overview(ids, now = new Date()) {
  const projects = Object.fromEntries(ids.map(id => [id, {
    waiting: 0, oldestWaitingAt: null, responses: 0, confirmed: 0, overdue: 0,
  }]));
  const rows = await Feedback.aggregate([
    { $match: { projectId: { $in: ids } } },
    { $group: { _id: "$projectId", responses: { $sum: 1 }, ...totals(now) } },
  ]);
  for (const { _id, ...counts } of rows) projects[_id] = counts;
  return { projects };
}

async function health(projectId, now = new Date()) {
  const today = +midnight(now);
  const start = new Date(today - 29 * day);
  const recent = key => ({ $match: { [key]: { $gte: start, $lte: now } } });
  const byDay = key => ({ $group: {
    _id: { $dateToString: { date: "$" + key, format: "%Y-%m-%d" } }, n: { $sum: 1 },
  } });
  // Keep only numbers in the sorted group. Averaging the middle two also
  // works for odd counts, where both indexes point to the same answer.
  const middle = offset => ({ $arrayElemAt: ["$times", { $floor: { $divide: [{ $subtract: ["$n", offset] }, 2] } }] });
  const [result] = await Feedback.aggregate([
    { $match: { projectId } },
    { $facet: {
      counts: [{ $group: {
        _id: null, ...totals(now), denied: count({ $eq: ["$verdict.answer", "no"] }),
        awaitingVerdict: count(filters(now).awaiting),
        dueSoon: count({ $and: [planned, { $gte: [due, new Date(today)] }, { $lt: [due, new Date(today + 7 * day)] }] }),
      } }, { $unset: "_id" }],
      received: [recent("timestamp"), byDay("timestamp")],
      answered: [recent("outcome.decidedAt"), byDay("outcome.decidedAt")],
      median: [
        recent("outcome.decidedAt"),
        { $project: { _id: 0, hours: { $divide: [{ $subtract: [decision, "$timestamp"] }, 3600000] } } },
        { $sort: { hours: 1 } },
        { $group: { _id: null, times: { $push: "$hours" }, n: { $sum: 1 } } },
        { $project: { hours: { $avg: [middle(1), middle(0)] } } },
      ],
    } },
  ]);
  const daily = Array.from({ length: 30 }, (_, i) => ({
    date: new Date(+start + i * day).toISOString().slice(0, 10), received: 0, answered: 0,
  }));
  for (const key of ["received", "answered"]) {
    for (const { _id, n } of result[key]) daily[(Date.parse(_id) - start) / day][key] = n;
  }
  return {
    ...(result.counts[0] || { waiting: 0, oldestWaitingAt: null, confirmed: 0, denied: 0, awaitingVerdict: 0, dueSoon: 0, overdue: 0 }),
    medianAnswerHours: result.median[0]?.hours ?? null,
    answered30d: daily.reduce((sum, d) => sum + d.answered, 0),
    received30d: daily.reduce((sum, d) => sum + d.received, 0), daily,
  };
}

module.exports = { overview, health, filters };
