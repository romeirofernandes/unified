const test = require("node:test");
const assert = require("node:assert/strict");
const { safePath, writablePath, editable, applyPatch, validateAssessment, repositoryName, sensitive } = require("../services/pr-policy");
test("source policy excludes secrets, sensitive systems, generated code and path escapes", () => {
  for (const path of ["../src/Button.tsx", "src/../Button.tsx", "src\\Button.tsx", ".env", ".github/workflows/test.yml", "backend/form.jsx", "src/auth/Button.tsx", "src/Payment.tsx", "src/AuthenticationForm.tsx", "src/PaymentController.tsx", "dist/widget.js", "src/config.ts", "src/api/route.ts"]) assert.equal(safePath(path), false, path);
  for (const path of ["frontend/src/components/Button.tsx", "src/pages/Feedbacks.jsx", "README.md", "src/Button.test.tsx"]) assert.equal(safePath(path), true, path);
  for (const path of ["src/Button.test.tsx", "src/__tests__/Button.tsx", "src/types.d.ts", "src/services/mail.ts", "src/lib/db.js", "scripts/release.js", "tool.js", "app/layout.tsx"]) assert.equal(writablePath(path), false, path);
  for (const path of ["src/components/Button.tsx", "src/hooks/use-filter.js", "src/lib/format.ts", "app/page.tsx"]) assert.equal(writablePath(path), true, path);
});
test("patches require unique exact source and stay inside the saved bounded context", () => {
  const files = [{ path: "src/Button.tsx", sha: "abc", content: '<button>Save</button>\n' }];
  assert.equal(applyPatch(files, [{ path: files[0].path, before: "Save", after: "Save changes" }])[0].content, '<button>Save changes</button>\n');
  for (const edits of [[], [{ path: "README.md", before: "Save", after: "Next" }], [{ path: files[0].path, before: "save", after: "Next" }], [{ path: files[0].path, before: "", after: "Next" }], [{ path: files[0].path, before: files[0].content, after: "" }], [{ path: files[0].path, before: "Save", after: "Next\n".repeat(201) }]]) assert.throws(() => applyPatch(files, edits));
  assert.throws(() => applyPatch([{ ...files[0], content: "Save Save" }], [{ path: files[0].path, before: "Save", after: "Next" }]));
});
test("the model cannot approve unsupported scope or incomplete assessments", () => {
  const value = { suitable: true, category: "ui_copy", reason: "The label is in this file.", plan: ["Correct the label."] };
  assert.equal(validateAssessment(value, [{ path: "src/Button.tsx" }]).suitable, true);
  assert.throws(() => validateAssessment({ ...value, category: "database" }, [{ path: "src/Button.tsx" }]));
  assert.throws(() => validateAssessment({ ...value, plan: [] }, [{ path: "src/Button.tsx" }]));
  assert.throws(() => validateAssessment(value, [{ path: "src/Button.test.tsx" }]));
  assert.throws(() => repositoryName("https://github.com/owner/repo"));
  assert.equal(repositoryName("owner/repo"), "owner/repo");
  assert.equal(sensitive("ghp_" + "x".repeat(30)), true);
});
test("helpers and pages that run on a server stay read-only", () => {
  const server = ['import fs from "node:fs"', 'const express = require("express")', '"use server"', 'module.exports = {}', 'import { cookies } from "next/headers"', 'import { Pool } from "pg"'];
  for (const content of server) for (const path of ["src/lib/format.ts", "app/page.tsx"]) assert.equal(editable({ path, content }), false, content);
  for (const content of ['import { useState } from "react"', 'import { path } from "./path"', 'export const label = "http"']) assert.equal(editable({ path: "src/hooks/use-filter.js", content }), true, content);
});
test("a patch cannot add network calls, environment access or unsafe code", () => {
  const file = { path: "src/hooks/use-filter.js", sha: "abc", content: 'export const load = () => fetch("/a");\nexport const label = "All";\n' };
  for (const after of ['fetch("/b")', 'eval("1")', "process.env.KEY", "document.cookie", 'new Function("x")']) assert.throws(() => applyPatch([file], [{ path: file.path, before: '"All"', after }]), /network call/, after);
  assert.equal(applyPatch([file], [{ path: file.path, before: '"All"', after: '"Everything"' }]).length, 1);
  assert.equal(applyPatch([file], [{ path: file.path, before: 'fetch("/a")', after: 'fetch("/a?all=1")' }]).length, 1);
  assert.throws(() => applyPatch([file], [{ path: file.path, before: "missing", after: "x" }]), /use-filter\.js was not found/);
});
