import test from "node:test";
import assert from "node:assert/strict";
import { dueText, fromDay, hoursText, toDay } from "../src/lib/duration.js";

test("promise dates count whole days, whatever the hour", () => {
  const now = new Date("2026-03-10T23:30:00Z");
  assert.equal(dueText("2026-03-10T00:00:00Z", now), "Due today");
  assert.equal(dueText("2026-03-11T00:00:00Z", now), "Due tomorrow");
  assert.equal(dueText("2026-03-09T00:00:00Z", now), "1 day overdue");
  assert.equal(dueText("2026-03-20T00:00:00Z", now), "Due in 10 days");
});
test("a picked day survives the trip to the API and back", () => {
  const picked = new Date(2026, 2, 1);
  assert.equal(toDay(picked), "2026-03-01");
  assert.equal(fromDay("2026-03-01T00:00:00.000Z").getTime(), picked.getTime());
  assert.equal(fromDay(null), undefined);
});
test("waiting times read in the largest useful unit", () => {
  assert.deepEqual([0.4, 1, 30, 72].map(hoursText), ["Under an hour", "1 hour", "30 hours", "3 days"]);
});
