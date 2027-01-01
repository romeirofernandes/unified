const test = require("node:test");
const assert = require("node:assert/strict");
const { captureSettings, cleanContext } = require("../services/report-context");

test("capture flags must be explicit booleans", () => {
  for (const value of [null, [], { details: "true" }, { screenshot: 1 }, { extra: true }]) {
    assert.throws(() => captureSettings(value), { status: 400 });
  }
  assert.deepEqual(captureSettings({ details: false }), { details: false });
});

test("context keeps bounded diagnostics and strips identifiers and secrets", () => {
  const context = cleanContext({
    page: "https://user:pass@example.com/orders/42/a%40example.com/507f1f77bcf86cd799439011/550e8400-e29b-41d4-a716-446655440000?key=test#private",
    browser: "B\0row\nser", language: "x".repeat(100), system: {}, other: true,
    errors: Array(8).fill({ message: "Failed a@example.com Bearer abc api_key=xyz 12345678 sk_test_value", at: "invalid", stack: "private" }),
  });
  assert.deepEqual(Object.keys(context), ["page", "browser", "language", "errors"]);
  assert.equal(context.page, "https://example.com/orders/:id/:id/:id/:id");
  assert.equal(context.browser, "Browser");
  assert.equal(context.language.length, 35);
  assert.equal(context.errors.length, 5);
  assert.deepEqual(context.errors[0], { message: "Failed [email] [redacted] [redacted] [redacted] [redacted]" });
  assert.equal(cleanContext({ page: "javascript:alert(1)", errors: [null, { message: [] }] }), undefined);
  const [error] = cleanContext({ errors: [{ message: "a ".repeat(500), at: "2026-01-01" }] }).errors;
  assert.equal(error.message.length, 300);
  assert.equal(error.at.toISOString(), "2026-01-01T00:00:00.000Z");
});

const { readScreenshot } = require("../services/report-context");
test("screenshots require matching signatures and at most one MiB of decoded bytes", () => {
  for (const [type, signature] of [["png", "89504e470d0a1a0a"], ["jpeg", "ffd8ff"], ["webp", "524946460000000057454250"]]) {
    const bytes = Buffer.alloc(1024 * 1024);
    bytes.write(signature, "hex");
    const prefix = `data:image/${type};base64,`;
    assert.deepEqual(readScreenshot(prefix + bytes.toString("base64")), { contentType: "image/" + type, bytes });
    assert.equal(readScreenshot(prefix + Buffer.concat([bytes, Buffer.alloc(1)]).toString("base64")), undefined);
    assert.equal(readScreenshot(prefix + Buffer.from("<svg></svg> ").toString("base64")), undefined);
  }
  assert.equal(readScreenshot("data:image/svg+xml;base64,PHN2Zy8+"), undefined);
  assert.equal(readScreenshot({}), undefined);
});

test("huge error messages are cut before matching, without leaving half a secret", () => {
  const began = process.hrtime.bigint();
  cleanContext({ errors: Array(5).fill({ message: "a-".repeat(4000) }) });
  assert.ok(Number(process.hrtime.bigint() - began) / 1e6 < 200);
  const [error] = cleanContext({ errors: [{ message: "x ".repeat(495) + "sk_live_" + "a".repeat(60) }] }).errors;
  assert.ok(!error.message.includes("sk_"));
});
