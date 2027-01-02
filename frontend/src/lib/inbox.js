import { responseDetails } from "./feedback-presentation.js";

export const inboxStates = ["open", "planned", "fixed", "declined"];
export const outcomeStates = ["planned", "fixed", "declined"];
export const outcomeLabels = { open: "Open", planned: "Planned", fixed: "Fixed", declined: "Declined" };
export const bulkLimit = 100;

export const inboxPath = (projectId, state, cursor) =>
  `/outcomes/${projectId}?state=${state}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;

export const stateOf = (item) => item.outcome?.state || "open";
export const savedOutcome = (item) => ({
  state: stateOf(item),
  note: item.outcome?.note || "",
  owner: item.outcome?.owner || "",
  ownerId: item.ownerId || null,
  dueAt: stateOf(item) === "planned" ? item.dueAt?.slice(0, 10) || null : null,
});

// The words people wrote lead; ratings, choices and dates support them.
export function inboxResponse(item, fields) {
  const { answers, timestamp } = responseDetails({ ...item, timestamp: item.createdAt }, fields);
  const answered = answers.filter((answer) => answer.value !== "No answer");
  const written = (type) => answered.find((answer) => answer.type === type);
  const primary = written("textarea") || written("text") || answered[0] || null;
  return { primary, facts: answered.filter((answer) => answer !== primary), timestamp };
}

// How far back a row goes: when it arrived while it is open, when it was answered after that.
const ages = { open: ["Today", "This week", "Waiting over a week"], answered: ["Today", "This week", "Earlier"] };
export function groupByAge(items, state, now = new Date()) {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const groups = [];
  for (const item of items) {
    const at = sortKey(item, state);
    const label = ages[state === "open" ? "open" : "answered"][at >= midnight ? 0 : at >= midnight - 6 * 86400000 ? 1 : 2];
    if (groups.at(-1)?.label !== label) groups.push({ label, items: [] });
    groups.at(-1).items.push(item);
  }
  return groups;
}

const sortKey = (item, state) => new Date((state === "open" ? item.createdAt : item.outcome?.decidedAt) || 0).getTime();
function sorted(items, state) {
  const direction = state === "open" ? 1 : -1;
  return [...items].sort((a, b) => direction * (sortKey(a, state) - sortKey(b, state) || String(a._id).localeCompare(String(b._id))));
}

// Move items to the given versions of themselves, keeping only those that still match this filter.
export function placeItems(page, filter, changed, previous = changed) {
  const ids = new Set(changed.map((item) => item._id));
  const counts = { ...page.counts };
  for (const item of previous) counts[stateOf(item)] = Math.max(0, counts[stateOf(item)] - 1);
  for (const item of changed) counts[stateOf(item)] += 1;
  const kept = page.items.filter((item) => !ids.has(item._id));
  const matching = changed.filter((item) => stateOf(item) === filter);
  // Editing in place must not make a row jump away from the reader.
  const inPlace = matching.length && matching.every((item) => page.items.some((row) => row._id === item._id));
  const items = inPlace
    ? page.items.filter((item) => !ids.has(item._id) || matching.some((row) => row._id === item._id)).map((item) => matching.find((row) => row._id === item._id) || item)
    : matching.length ? sorted([...kept, ...matching], filter) : kept;
  return { ...page, items, counts };
}

export function withOutcome(item, { state, note = "", owner = "", ownerId = null, dueAt = null }, now = new Date()) {
  return {
    ...item,
    proposal: null,
    ownerId: state === "open" ? null : ownerId,
    dueAt: state === "planned" ? dueAt : null,
    outcome: state === "open" ? null : { state, note: note.trim(), owner: owner.trim(), decidedAt: now.toISOString(), notifiedAt: null },
  };
}

export function appendPage(page, next) {
  const seen = new Set(page.items.map((item) => item._id));
  return { ...next, items: [...page.items, ...next.items.filter((item) => !seen.has(item._id))] };
}

// The next response after the ones leaving the list, or the closest one before them.
export function nextSelection(items, currentId, leaving) {
  const gone = new Set(leaving);
  if (!gone.has(currentId)) return currentId;
  const index = items.findIndex((item) => item._id === currentId);
  const after = items.slice(index + 1).find((item) => !gone.has(item._id));
  const before = items.slice(0, Math.max(0, index)).reverse().find((item) => !gone.has(item._id));
  return (after || before)?._id || "";
}

// Every write replaces the note, owner and date, so only responses that share them can go together.
export function outcomeGroups(changes) {
  const groups = new Map();
  for (const { id, state, note = "", owner = "", ownerId = null, dueAt = null } of changes) {
    const key = JSON.stringify([state, note, owner, ownerId, dueAt]);
    let group = groups.get(key)?.at(-1);
    if (!group || group.feedbackIds.length === bulkLimit) {
      group = { feedbackIds: [], state, note, owner, ownerId, ...(state === "planned" ? { dueAt } : {}) };
      groups.set(key, [...(groups.get(key) || []), group]);
    }
    group.feedbackIds.push(id);
  }
  return [...groups.values()].flat();
}

export function outcomeNotice(state, count, { emailed = false, notification } = {}) {
  const subject = count === 1 ? "" : `${count} responses `;
  const verb = state === "open" ? "reopened" : `marked ${state}`;
  const text = `${subject}${verb}`;
  const base = text[0].toUpperCase() + text.slice(1);
  if (!emailed) return `${base}.`;
  if (notification === "sent") return `${base} and reply sent.`;
  if (notification === "failed") return `${base}, but the reply couldn’t be sent.`;
  return `${base}. No reply was sent.`;
}

const blocked = "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox'], [role='listbox'], [role='menu'], [role='dialog'], [role='alertdialog']";
export function inboxShortcut(event) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  if (event.target?.isContentEditable || event.target?.closest?.(blocked)) return null;
  if (event.key === "ArrowDown" || event.key.toLowerCase() === "j") return { move: 1 };
  if (event.key === "ArrowUp" || event.key.toLowerCase() === "k") return { move: -1 };
  // Holding a number must not answer the whole queue.
  const state = outcomeStates[Number(event.key) - 1];
  return state && !event.repeat ? { state } : null;
}
