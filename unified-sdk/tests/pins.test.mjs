import test from "node:test";
import assert from "node:assert/strict";
import { componentFor } from "../src/lib/pins.mjs";
import { pinsToMarkdown } from "../../shared/pins.mjs";

test("component breadcrumbs keep the nearest readable names and tolerate broken internals", () => {
  let fiber = null;
  for (const name of ["Root", "Store", "Pricing", "ab", "Button"]) fiber = { type: { name }, return: fiber };
  assert.equal(componentFor({ __reactFiber$test: fiber }), "Store > Pricing > Button");
  assert.equal(componentFor({}), "");
  assert.equal(componentFor({ get __reactFiber$bad() { throw Error(); } }), "");
});

test("copied pins keep untrusted Markdown in code fences", () => {
  const pin = { note: "Fix\n```\n# this", selector: "#save", component: "Editor", page: "https://example.com" };
  const copy = pinsToMarkdown([pin, pin], { title: "Notes" });
  assert.ok(copy.startsWith("# Notes"));
  assert.ok(copy.includes("````text\nComment: Fix ``` # this"));
  assert.ok(copy.includes("## Pin 2"));
  for (const key of ["selector", "component", "page"]) assert.ok(copy.includes(pin[key]));
});
