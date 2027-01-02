import { stageEvents, stages } from "./fix-pipeline.js";
import { traceTools } from "./trace-tools.js";

const order = stages.map((stage) => stage.id);
const count = (value, unit) => `${value} ${unit}${value === 1 ? "" : "s"}`;
export const fileName = (path) => path.split("/").at(-1);

// What each kind of work is called once it is done, and while it is going on.
const words = {
  look: [() => "Looked through your repository", () => "Looking through your repository"],
  read: [(row) => `Read ${count(row.files.length, "file")}`, (row) => `Reading ${fileName(row.files.at(-1))}`],
  search: [() => "Searched your code", () => "Searching your code"],
  think: [() => "Worked out a plan", () => "Working out a plan"],
  write: [() => "Wrote the change", () => "Writing the change"],
  test: [() => "Wrote a test", () => "Writing a test"],
  check: [() => "Checked the change", () => "Checking the change"],
  correct: [(row) => row.notes.length > 1 ? `Corrected itself ${row.notes.length} times` : "Corrected itself", () => "Correcting itself"],
};
const asked = { "Select files": "look", "Assess scope": "think", "Generate patch": "write", "Review patch": "check", "Write test": "test" };
const git = { "Create commit": ["Made the commit", "Making the commit"], "Open draft PR": ["Opened the draft pull request", "Opening the draft pull request"], "Push repair": ["Pushed a repair", "Pushing a repair"] };
const looking = /^(Reading (the )?repository|GitHub access verified|Searched inside|Found \d|Matched the)/;
// Bookkeeping the other rows already cover.
const quiet = /^(Selected \d|Loaded \d|Added |Repository context|Generating a bounded|Assessment (passed|complete)|Fix queued|Retry requested|Resuming|Waiting (\d+s )?for the request limit|Patch validated\. Opening|Preparing the Git|Writing one regression|The (plan broke|model returned an invalid)|Publishing the regression|Step \d+ of \d+ (reviewed|committed)|New commits on)/;
const limited = /^Waiting (\d+s )?for the request limit/;

/** A run keeps the log of every try. Only what came after the last restart describes the fix on screen. */
export function latestTry(run) {
  const events = run.events || [];
  const restarts = events.flatMap((event, index) => /^Retry requested|Assessing again from/.test(event.message || "") ? [{ index, from: order.indexOf(event.stage || "scope") }] : []);
  const kept = events.filter((event, index) => !restarts.some((restart) => index < restart.index && Math.max(0, order.indexOf(event.stage || "scope")) >= restart.from));
  const earlier = restarts.map(({ index }) => {
    const stopped = events[index - 1]?.status === "failed" ? events[index - 1] : events[index];
    return { at: stopped.at, reason: stopped.message };
  });
  return { run: { ...run, events: kept }, earlier };
}

const kindOf = (row, stageId) => {
  const message = row.messages.at(-1) || "";
  if (row.tool === "ai") return asked[row.label] || (stageId === "scope" ? "think" : "write");
  if (row.key.startsWith("step:")) return "step";
  if (row.label === "Correct edits") return "correct";
  if (row.key.startsWith("read:")) return "read";
  if (row.label === "Search source") return "search";
  if (git[row.label]) return "git";
  if (looking.test(message)) return "look";
  if (quiet.test(message)) return "";
  return row.tool === "edit" ? "check" : "note";
};

/** Turns the raw log of one stage into the handful of things it did. */
export function stageStory(run, stage) {
  const rows = [];
  let step;
  for (const raw of traceTools(stageEvents(run, stage.id), stage.state)) {
    const kind = kindOf(raw, stage.id);
    if (!kind) continue;
    const message = raw.messages.at(-1) || "";
    if (kind === "step") {
      step = { id: raw.key, kind, title: raw.messages[0].split(" · ").slice(1).join(" · ") || raw.label, files: [], terms: [], notes: [], ms: 0, state: raw.state };
      rows.push(step);
      continue;
    }
    // Work inside a step belongs to that step.
    const inStep = step && ["write", "check", "correct"].includes(kind);
    const id = inStep ? step.id : kind === "git" ? raw.label : kind === "note" ? message : kind;
    let row = rows.find((item) => item.id === id);
    if (!row) rows.push(row = { id, kind, files: [], terms: [], notes: [], ms: 0, title: kind === "git" ? raw.label : message });
    if (!inStep) row.state = raw.state;
    row.ms += raw.durationMs || 0;
    if (kind === "read" && !row.files.includes(raw.target)) row.files.push(raw.target);
    if (kind === "search") for (const term of message.replace(/^Searched the source for |\.$/g, "").split(", ")) if (!row.terms.includes(term)) row.terms.push(term);
    if (kind === "correct") row.notes.push(message.replace(/^Attempt \d+ was turned down\. | Correcting it\.$/g, ""));
  }
  // It reads and thinks in turns. The plan is what came of all of it, so it goes last.
  const last = (row) => Number(row.kind === "think") + 2 * Number(row.kind === "note");
  return rows.sort((a, b) => last(a) - last(b)).map((row) => {
    const live = row.state === "running";
    const label = row.kind === "git" ? git[row.title][live ? 1 : 0] : words[row.kind]?.[live ? 1 : 0](row) || row.title;
    return { ...row, label };
  });
}

/** One plain sentence on what is happening right now, and when it started. */
export function liveLine(run, stage) {
  const event = stageEvents(run, stage.id).at(-1);
  if (!event || ["queued", "queued_fix"].includes(run.status)) return { text: limited.test(run.message) ? "Waiting for the AI’s limit to reset. It carries on by itself." : "In line. It starts by itself.", since: null };
  const at = event.at;
  if (limited.test(event.message)) return { text: "Waiting for the AI’s limit to reset. It carries on by itself.", since: at };
  const raw = traceTools(stageEvents(run, stage.id), stage.state).findLast((row) => row.state === "running" && !row.key.startsWith("step:"));
  const kind = raw && kindOf(raw, stage.id);
  const fallback = { scope: words.look[1](), patch: words.write[1](), pr: git["Open draft PR"][1] }[stage.id] || stage.label;
  const text = kind === "read" ? words.read[1]({ files: [raw.target] }) : kind === "git" ? git[raw.label][1] : words[kind]?.[1]({}) || fallback;
  const steps = run.steps || [];
  const index = steps.findIndex((step) => step.status === "working");
  return { text: stage.id === "patch" && steps.length > 1 && index >= 0 ? `${text}, step ${index + 1} of ${steps.length}` : text, since: at };
}

/** How long a stage took from its first event to its last, in words. */
export function spent(ms) {
  if (!(ms >= 1000)) return "";
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : seconds < 3600 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${Math.round(seconds / 3600)}h`;
}
export function stageTime(run, stageId) {
  const times = stageEvents(run, stageId).map((event) => new Date(event.at).getTime()).filter(Number.isFinite);
  return times.length ? spent(Math.max(...times) - Math.min(...times)) : "";
}
