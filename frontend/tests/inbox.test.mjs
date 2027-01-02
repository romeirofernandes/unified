import test from "node:test";
import assert from "node:assert/strict";
import { appendPage, inboxPath, inboxResponse, inboxShortcut, nextSelection, outcomeGroups, outcomeNotice, placeItems, savedOutcome, withOutcome, groupByAge } from "../src/lib/inbox.js";

const row = (id, day, outcome = null) => ({ _id: id, createdAt: `2026-01-0${day}T00:00:00.000Z`, formAnswers: {}, issues: [], outcome, canReply: false });
const page = () => ({ items: [row("a", 1), row("b", 2), row("c", 3)], counts: { open: 5, planned: 1, fixed: 0, declined: 0 }, nextCursor: "next" });

test("an outcome leaves the open list and a rollback puts it back in order", () => {
  const start = page();
  const original = start.items[1];
  const changed = withOutcome(original, { state: "fixed", note: " Done " });
  const moved = placeItems(start, "open", [changed], [original]);
  assert.deepEqual(moved.items.map((item) => item._id), ["a", "c"]);
  assert.deepEqual(moved.counts, { open: 4, planned: 1, fixed: 1, declined: 0 });
  assert.equal(changed.outcome.note, "Done");
  const restored = placeItems(moved, "open", [original], [changed]);
  assert.deepEqual(restored.items, start.items);
  assert.deepEqual(restored.counts, start.counts);
  assert.equal(start.items.length, 3);
});
test("editing a note keeps the row where it was", () => {
  const items = ["a", "b"].map((id, index) => row(id, 1, { state: "planned", note: "", owner: "", decidedAt: `2026-02-0${3 - index}T00:00:00.000Z` }));
  const start = { items, counts: { open: 0, planned: 2, fixed: 0, declined: 0 }, nextCursor: null };
  const next = placeItems(start, "planned", [withOutcome(items[1], { state: "planned", note: "Soon" })], [items[1]]);
  assert.deepEqual(next.items.map((item) => item._id), ["a", "b"]);
  assert.equal(next.items[1].outcome.note, "Soon");
  assert.equal(next.counts.planned, 2);
});
test("reopening clears the outcome", () => {
  const planned = withOutcome(row("a", 1), { state: "planned", owner: "Support", ownerId: "u", dueAt: "2026-03-01" });
  assert.deepEqual(savedOutcome(planned), { state: "planned", note: "", owner: "Support", ownerId: "u", dueAt: "2026-03-01" });
  assert.deepEqual(savedOutcome(withOutcome(planned, { state: "fixed", dueAt: "2026-03-01" })).dueAt, null);
  assert.equal(withOutcome(planned, { state: "open" }).outcome, null);
});
test("selection moves forward, then back, and stays when its response stays", () => {
  const { items } = page();
  assert.equal(nextSelection(items, "b", ["b"]), "c");
  assert.equal(nextSelection(items, "a", ["a", "b"]), "c");
  assert.equal(nextSelection(items, "c", ["c"]), "b");
  assert.equal(nextSelection(items, "a", ["b"]), "a");
  assert.equal(nextSelection(items, "a", ["a", "b", "c"]), "");
});
test("bulk writes preserve different notes and never exceed the API limit", () => {
  const changes = Array.from({ length: 101 }, (_, index) => ({ id: String(index), state: "planned" }));
  assert.deepEqual(outcomeGroups(changes).map((group) => group.feedbackIds.length), [100, 1]);
  const groups = outcomeGroups([{ id: "a", state: "fixed", note: "One" }, { id: "b", state: "fixed" }]);
  assert.deepEqual(groups.map(({ note }) => note), ["One", ""]);
});
test("pages append without repeats and cursors are encoded", () => {
  const next = appendPage(page(), { items: [row("c", 3), row("d", 4)], counts: page().counts, nextCursor: null });
  assert.deepEqual(next.items.map((item) => item._id), ["a", "b", "c", "d"]);
  assert.equal(next.nextCursor, null);
  assert.equal(inboxPath("project-1", "open", "a b"), "/outcomes/project-1?state=open&cursor=a%20b");
});
test("written answers lead over ratings and removed questions", () => {
  const fields = [{ _id: "rating", type: "slider", label: "Rating" }, { _id: "words", type: "textarea", label: "What happened?" }];
  const view = inboxResponse({ ...row("a", 1), formAnswers: { rating: 0, words: "Export stops halfway", old: "Yes" } }, fields);
  assert.equal(view.primary.value, "Export stops halfway");
  assert.deepEqual(view.facts.map(({ label, value }) => [label, value]), [["Rating", "0"], ["Removed question", "Yes"]]);
  assert.equal(inboxResponse(row("a", 1), fields).primary, null);
});
test("shortcuts move and answer, but never while typing, holding or using a modifier", () => {
  const key = (value, extra) => inboxShortcut({ key: value, target: { closest: () => null }, ...extra });
  assert.deepEqual(["ArrowDown", "j", "ArrowUp", "k"].map((value) => key(value).move), [1, 1, -1, -1]);
  assert.deepEqual(["1", "2", "3"].map((value) => key(value).state), ["planned", "fixed", "declined"]);
  assert.equal(key("4"), null);
  assert.equal(key("Enter"), null);
  assert.equal(key("2", { target: { closest: () => ({}) } }), null);
  assert.equal(key("2", { target: { isContentEditable: true } }), null);
  assert.equal(key("2", { repeat: true }), null);
  assert.deepEqual(key("j", { repeat: true }), { move: 1 });
  for (const modifier of ["metaKey", "ctrlKey", "altKey", "shiftKey", "isComposing", "defaultPrevented"]) assert.equal(key("1", { [modifier]: true }), null);
});
test("notices say what happened to the email", () => {
  assert.equal(outcomeNotice("planned", 1), "Marked planned.");
  assert.equal(outcomeNotice("declined", 3), "3 responses marked declined.");
  assert.equal(outcomeNotice("fixed", 1, { emailed: true, notification: "sent" }), "Marked fixed and reply sent.");
  assert.match(outcomeNotice("fixed", 1, { emailed: true, notification: "failed" }), /couldn’t be sent/);
  assert.match(outcomeNotice("fixed", 1, { emailed: true, notification: "skipped" }), /No reply was sent/);
});
test("rows are grouped by how long someone has waited, or by when they were answered", () => {
  const now = new Date(2026, 10, 20, 12);
  const row = (days, more) => ({ _id: String(days), createdAt: new Date(2026, 10, 20 - days, 9).toISOString(), ...more });
  assert.deepEqual(groupByAge([row(9), row(6), row(1), row(0)], "open", now).map((group) => [group.label, group.items.length]), [["Waiting over a week", 1], ["This week", 2], ["Today", 1]]);
  const answered = row(30, { outcome: { state: "fixed", decidedAt: new Date(2026, 10, 20, 8).toISOString() } });
  assert.deepEqual(groupByAge([answered], "fixed", now).map((group) => group.label), ["Today"]);
  assert.deepEqual(groupByAge([], "open", now), []);
});
