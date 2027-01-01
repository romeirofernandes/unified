import test from "node:test";
import assert from "node:assert/strict";
import { reportLink } from "../src/lib/report-link.mjs";

test("web addresses are accepted", () => {
  assert.equal(reportLink("https://unified.example.com/r/abc"), "https://unified.example.com/r/abc");
  assert.equal(reportLink("http://localhost:5173/r/abc"), "http://localhost:5173/r/abc");
});

test("anything else is not a link", () => {
  for (const value of [undefined, null, 7, {}, "", "/r/abc", "//example.com/r", "javascript:alert(1)", " JavaScript:alert(1)", "java\nscript:alert(1)", "data:text/html,hi", "blob:https://example.com/1", "ftp://example.com", "https://user:pass@example.com"]) assert.equal(reportLink(value), null, String(value));
});
