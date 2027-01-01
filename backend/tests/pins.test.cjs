const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanPins } = require("../services/pins");

const pin = {
  note: "Fix\0me a@example.com", text: "a@example.com", component: "a@example.com",
  element: "button", selector: "#add", page: "https://example.com/product/123?secret=abc",
  rect: { x: 1, y: -20, width: 20, height: 40 }, viewport: { width: 320, height: 640 },
};

test("pins have bounded, redacted fields and no caller-supplied ids", () => {
  const result = cleanPins(Array(11).fill({ ...pin, _id: "bad", extra: 1 }));
  assert.equal(result.length, 10);
  assert.deepEqual(result[0], { ...pin, note: "Fix me [email]", text: "[email]", component: "[email]", page: "https://example.com/product/:id" });
  assert.equal(cleanPins([{ ...pin, note: "x".repeat(501) }])[0].note.length, 500);
});

test("bad pins cannot invalidate the submission", () => {
  for (const bad of [{ selector: "x".repeat(301) }, { note: " " }, { element: {} }, { page: "file:///test" },
    { rect: { ...pin.rect, x: 0.5 } }, { viewport: { width: { toString: null }, height: 3 } }]) {
    assert.deepEqual(cleanPins([null, { ...pin, ...bad }]), []);
  }
});
