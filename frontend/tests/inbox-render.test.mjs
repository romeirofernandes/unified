import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import path from "node:path";

const source = `
import React from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { FluidRoot } from "./src/components/fluid-root";
import Inbox from "./src/pages/Inbox";
import InboxDetail from "./src/components/inbox/InboxDetail";
import RunOverview from "./src/components/pull-requests/RunOverview";
import { LoadingState } from "./src/components/shared/LoadingLayouts";
export { setPage } from "@/hooks/use-api-resource";
const html = (node, url = "/dashboard/inbox") => renderToString(<MemoryRouter initialEntries={[url]}><FluidRoot>{node}</FluidRoot></MemoryRouter>);
export const inbox = url => html(<Inbox />, url);
export const detail = props => html(<InboxDetail {...props} />);
export const repairs = props => html(<RunOverview run={{ issue: { title: "Fix a label" }, acceptance: "The label reads Save.", ...props }} />);
export const loading = () => html(<LoadingState variant="route" />);
`;
const result = await build({
  stdin: { contents: source, loader: "jsx", resolveDir: process.cwd() },
  bundle: true, platform: "node", format: "cjs", write: false, jsx: "automatic",
  nodePaths: [path.resolve("node_modules")], loader: { ".css": "empty" }, alias: { "@": path.resolve("src") }, define: { "import.meta.env": "{}" },
  plugins: [{ name: "fixtures", setup(builder) {
    const fixtures = {
      "@/hooks/use-auth": 'export const useAuth = () => ({ user: { uid: "user-1" } });',
      "@/firebaseConfig": "export const auth = {};",
      "@/hooks/use-api-resource": 'let page; export const setPage = value => { page = value; }; export const useApiResource = path => ({ data: path === "/projects" ? [{ _id: "project-1", name: "Sample project", fields: [{ _id: "words", type: "textarea", label: "What happened?" }] }] : page, loading: false, error: "", refresh() {}, reload() {}, setData() {} });',
    };
    builder.onResolve({ filter: /^@\/(hooks\/use-auth|hooks\/use-api-resource|firebaseConfig)$/ }, ({ path: name }) => ({ path: name, namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path: name }) => ({ loader: "js", contents: fixtures[name] }));
  } }],
});
const mod = { exports: {} };
new Function("require", "module", "exports", result.outputFiles[0].text)(createRequire(import.meta.url), mod, mod.exports);
const { inbox, detail, repairs, loading, setPage } = mod.exports;

const item = { _id: "a", createdAt: "2026-01-01T00:00:00.000Z", formAnswers: { words: "Export stops halfway" }, issues: [{ _id: "i", title: "Fix export", status: "todo" }], outcome: null, canReply: true };
const counts = { open: 1, planned: 0, fixed: 4, declined: 0 };
const props = { item, fields: [], projectId: "project-1", form: { note: "", owner: "", send: false } };

test("the inbox leads with the response, its issues and the three outcomes", () => {
  setPage({ items: [item], counts, nextCursor: null });
  const markup = inbox("/dashboard/inbox?project=project-1&response=a");
  for (const text of ["What happened?", "Export stops halfway", "Fix export", "Owner", "Note", "Planned", "Fixed", "Declined", "Send this reply"]) assert.ok(markup.includes(text), `Missing ${text}`);
  assert.match(markup, /<blockquote[^>]*font-heading/);
  assert.doesNotMatch(markup, /<select|type="checkbox"|aria-busy="true"/);
});
test("empty lists tell an answered inbox from an unused one", () => {
  setPage({ items: [], counts: { ...counts, open: 0 }, nextCursor: null });
  assert.match(inbox("/dashboard/inbox"), /Every response has an answer\.<\/h2>/);
  assert.match(inbox("/dashboard/inbox?state=planned"), /Nothing planned yet/);
  setPage({ items: [], counts: { open: 0, planned: 0, fixed: 0, declined: 0 }, nextCursor: null });
  assert.match(inbox("/dashboard/inbox"), /Responses will land here/);
});
test("a reply is offered only when one can be sent, and the button says so", () => {
  assert.doesNotMatch(detail(props), /Fix and send reply/);
  assert.match(detail({ ...props, form: { ...props.form, send: true } }), /Fix and send reply/);
  assert.doesNotMatch(detail({ ...props, item: { ...item, canReply: false } }), /Send this reply/);
  const outcome = { state: "fixed", note: "", owner: "", decidedAt: "2026-01-02T00:00:00.000Z", notifiedAt: "2026-01-02T00:00:00.000Z" };
  const replied = detail({ ...props, item: { ...item, outcome } });
  assert.match(replied, /Reply sent/);
  assert.doesNotMatch(replied, /Send this reply/);
});
test("repair attempts show their checks and commit, and hide when there are none", () => {
  assert.doesNotMatch(repairs({ repository: "owner/repo" }), /Repair attempts/);
  const markup = repairs({ repository: "owner/repo", repairs: [
    { attempt: 1, failedChecks: ["tests", "lint"], reason: "A label was missing.", status: "pushed", commitSha: "abcdef1234567890" },
    { attempt: 2, failedChecks: ["tests"], reason: "", status: "stopped", commitSha: "" },
  ] });
  for (const text of ["tests, lint", "A label was missing.", "Repaired", "Couldn’t repair", "https://github.com/owner/repo/commit/abcdef1234567890"]) assert.ok(markup.includes(text), `Missing ${text}`);
  assert.equal((markup.match(/\/commit\//g) || []).length, 1);
});
test("the inbox route has its own skeleton", () => {
  const markup = loading();
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, /Every response gets an answer/);
});
