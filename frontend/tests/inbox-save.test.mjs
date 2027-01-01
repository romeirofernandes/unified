import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import path from "node:path";

// Runs the real hook and cache against a small stand-in for React and a fake API.
const result = await build({
  stdin: { contents: 'export { useInbox } from "./src/components/inbox/use-inbox"; export { begin } from "react"; export { setApi } from "@/lib/api"; export { cacheResource, readResource } from "@/lib/resource-cache"; export { inboxPath, savedOutcome } from "@/lib/inbox";', loader: "js", resolveDir: process.cwd() },
  bundle: true, platform: "node", format: "cjs", write: false, alias: { "@": path.resolve("src") },
  plugins: [{ name: "fixtures", setup(builder) {
    const fixtures = {
      react: `let slots = [], cursor = 0, effects = [];
        export const begin = render => { cursor = 0; effects = []; const value = render(); for (const run of effects) run(); return value; };
        const slot = make => { const i = cursor++; if (!(i in slots)) slots[i] = make(); return slots[i]; };
        export const useRef = value => slot(() => ({ current: value }));
        export const useState = value => { const state = slot(() => ({ value: typeof value === "function" ? value() : value })); return [state.value, next => { state.value = next; }]; };
        export const useCallback = fn => fn;
        export const useEffect = (fn, deps) => { const saved = slot(() => ({})); if (!deps || !saved.deps || deps.some((dep, i) => dep !== saved.deps[i])) effects.push(fn); saved.deps = deps; };`,
      api: "let api; export const setApi = value => { api = value; }; export const apiRequest = (...args) => api(...args);",
      resource: `import { cacheResource, prefetchResource, readResource } from "@/lib/resource-cache";
        export const useApiResource = (path, uid) => ({ data: readResource(path, uid)?.data ?? null, error: "", refresh: () => prefetchResource(path, uid, true), setData: value => cacheResource(path, uid, typeof value === "function" ? value(readResource(path, uid)?.data) : value) });`,
    };
    const map = [[/^react$/, "react"], [/^(@\/lib|\.)\/api(\.js)?$/, "api"], [/^@\/hooks\/use-api-resource$/, "resource"]];
    for (const [filter, name] of map) builder.onResolve({ filter }, () => ({ path: name, namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path: name }) => ({ loader: "js", contents: fixtures[name], resolveDir: process.cwd() }));
  } }],
});
globalThis.window = { addEventListener() {}, removeEventListener() {} };
const mod = { exports: {} };
new Function("module", "exports", result.outputFiles[0].text)(mod, mod.exports);
const { useInbox, begin, setApi, cacheResource, readResource, inboxPath, savedOutcome } = mod.exports;

const row = (id, day) => ({ _id: id, createdAt: `2026-01-0${day}T00:00:00.000Z`, formAnswers: {}, issues: [], outcome: null, canReply: true });
const open = inboxPath("project-1", "open");
const seed = () => cacheResource(open, "user-1", { items: [row("a", 1), row("b", 2), row("c", 3)], counts: { open: 3, planned: 0, fixed: 0, declined: 0 }, nextCursor: null });
const render = (filter = "open") => begin(() => useInbox("project-1", "user-1", filter));
const list = () => readResource(open, "user-1").data;
const ids = () => list().items.map((item) => item._id);

test("a save moves the response at once, then undo returns it", async () => {
  seed();
  const calls = [];
  let release;
  setApi((url, options) => { calls.push([url, options.body]); return new Promise((resolve) => { release = resolve; }); });
  const inbox = render();
  const saving = inbox.save([{ item: list().items[1], state: "planned", note: "Soon", owner: "" }]);
  assert.deepEqual(ids(), ["a", "c"]);
  assert.equal(list().counts.planned, 1);
  release({ item: { ...row("b", 2), outcome: { state: "planned", note: "Soon", owner: "", decidedAt: "2026-02-01T00:00:00.000Z" } }, counts: { open: 2, planned: 7, fixed: 0, declined: 0 }, notification: "skipped" });
  const { saved } = await saving;
  assert.equal(list().counts.planned, 7, "server counts win once nothing is pending");
  assert.deepEqual(calls[0], ["/outcomes/project-1/b", { state: "planned", note: "Soon", owner: "", ownerId: null, dueAt: null, notify: false, decidedAt: null }]);

  const undoing = render().save(saved.map(({ item, current }) => ({ item: current, ...savedOutcome(item) })));
  assert.deepEqual(ids(), ["a", "b", "c"]);
  assert.equal(list().items[1].outcome, null);
  release({ item: row("b", 2), counts: { open: 3, planned: 6, fixed: 0, declined: 0 }, notification: "skipped" });
  await undoing;
  assert.equal(calls[1][1].state, "open");
});
test("a failed save restores the list and reports why", async () => {
  seed();
  const before = structuredClone(list());
  setApi(async () => { throw new Error("Offline"); });
  const outcome = await render().save([{ item: list().items[0], state: "declined" }]);
  assert.equal(outcome.error, "Offline");
  assert.equal(outcome.saved.length, 0);
  assert.deepEqual(list(), before);
});
test("losing contact while sending is reported as unconfirmed, a rejection is not", async () => {
  for (const [status, expected] of [[undefined, true], [500, undefined]]) {
    seed();
    setApi(async (url, options) => { if (options.method === "PATCH") throw Object.assign(new Error("No answer"), { status }); return structuredClone(list()); });
    const outcome = await render().save([{ item: list().items[0], state: "fixed" }], { notify: true });
    assert.equal(outcome.unconfirmed, expected);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
});
test("a bulk save uses one request, never asks for email, and keeps only what succeeded", async () => {
  seed();
  const calls = [];
  setApi(async (url, options) => {
    calls.push([url, options.body]);
    if (options.body.note === "Different") throw new Error("Offline");
    return { updated: 2, counts: { open: 1, planned: 0, fixed: 2, declined: 0 } };
  });
  const [a, b, c] = list().items;
  await render().save([{ item: a, state: "fixed" }, { item: b, state: "fixed" }]);
  assert.deepEqual(calls, [["/outcomes/project-1", { feedbackIds: ["a", "b"], state: "fixed", note: "", owner: "", ownerId: null, seen: { a: null, b: null } }]]);
  assert.deepEqual(ids(), ["c"]);
  seed();
  const partial = await render().save([{ item: a, state: "fixed" }, { item: c, state: "fixed", note: "Different" }]);
  assert.deepEqual([partial.saved.length, partial.failed.length], [1, 1]);
  assert.deepEqual(ids(), ["b", "c"]);
});
test("switching filters mid-save refreshes the list being shown", async () => {
  seed();
  const reads = [];
  let release;
  setApi((url, options) => {
    if (options.method === "PATCH") return new Promise((resolve) => { release = resolve; });
    reads.push(url);
    return Promise.resolve({ items: [], counts: { open: 2, planned: 1, fixed: 0, declined: 0 }, nextCursor: null });
  });
  const saving = render().save([{ item: list().items[0], state: "planned" }]);
  render("planned");
  release({ item: row("a", 1), counts: { open: 2, planned: 1, fixed: 0, declined: 0 } });
  await saving;
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(reads.at(-1), inboxPath("project-1", "planned"));
  assert.equal(reads.length, 2);
});

test("responses that changed meanwhile come back, and the rest take the server's time for undo", async () => {
  seed();
  const decidedAt = "2026-03-01T00:00:00.000Z";
  setApi(async (url, options) => options.method === "PATCH" ? { updated: 1, decidedAt, skipped: ["b"], counts: { open: 2, planned: 0, fixed: 1, declined: 0 } } : structuredClone(list()));
  const [a, b] = list().items;
  const outcome = await render().save([{ item: a, state: "fixed" }, { item: b, state: "fixed" }]);
  assert.deepEqual(outcome.failed.map((item) => item._id), ["b"]);
  assert.equal(outcome.saved[0].current.outcome.decidedAt, decidedAt);
  assert.equal(outcome.saved[0].current.unsettled, undefined);
  assert.deepEqual(ids(), ["b", "c"]);
});
