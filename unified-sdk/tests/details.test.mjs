import test from "node:test";
import assert from "node:assert/strict";
import { addError, browserName, cleanText, collectDetails, pageAddress, systemName, watchErrors } from "../src/lib/details.mjs";

test("emails are removed from error text", () => {
  assert.equal(cleanText("No account for ada.l+test@example.com."), "No account for [email]");
  assert.equal(cleanText("user ada%40example.com missing"), "user [email] missing");
  assert.equal(cleanText('{"email":"ada@example.com"}'), '{"email":"[email]"}');
});

test("query strings, fragments and logins are removed from addresses", () => {
  assert.equal(cleanText("GET https://api.example.com/v1/items?user=7&key=abc failed"), "GET https://api.example.com/v1/items failed");
  assert.equal(cleanText("at https://app.example.com/#access_token=abc"), "at https://app.example.com/");
  assert.equal(cleanText("GET /search?q=private+words 500"), "GET /search 500");
  assert.equal(cleanText("https://ada:hunter2@example.com/x"), "https://example.com/x");
});

test("tokens and keys are removed however they are written", () => {
  for (const secret of ["eyJhbGciOiJI.eyJzdWIiOiIx.SflKxwRJ", "sk_live_abcdefgh1234", "ghp_abcdefgh12345678", "AKIAABCDEFGHIJKLMNOP", "9f8b7c6d5e4f3a2b1c0d9e8f", "abcDEF123-abcDEF123-abcDEF123"]) {
    const text = cleanText(`Failed with ${secret} here`);
    assert.ok(!text.includes(secret), secret);
    assert.match(text, /^Failed with \[removed\] here$/);
  }
  assert.ok(!cleanText("Authorization: Bearer abc.def-123").includes("abc"));
  assert.ok(!cleanText("token=short1").includes("short1"));
  assert.ok(!cleanText('{"password":"two words"}').includes("words"));
  assert.ok(!cleanText("card 4242 4242 4242 4242").includes("4242"));
});

test("ordinary errors stay readable", () => {
  for (const message of ["Cannot read properties of undefined (reading 'map')", "Unexpected token '<' at line 12", "ChunkLoadError: Loading chunk 12 failed", "Maximum update depth exceeded. This can happen when a component repeatedly calls setState."]) assert.equal(cleanText(message), message);
});

test("text is limited, and cut only after cleaning", () => {
  assert.equal(cleanText("word ".repeat(200)).length <= 300, true);
  const text = cleanText(`${"x ".repeat(145)}ada.lovelace@example.com`);
  assert.ok(!text.includes("ada"));
  const began = performance.now();
  cleanText("a1".repeat(500_000));
  cleanText("a@".repeat(1000));
  cleanText("1 ".repeat(1000));
  assert.ok(performance.now() - began < 500);
  for (const value of [undefined, null, {}, []]) assert.equal(cleanText(value), "");
});

test("the page is its origin and path only", () => {
  assert.equal(pageAddress("https://app.example.com/settings?tab=1#billing"), "https://app.example.com/settings");
  assert.equal(pageAddress("https://app.example.com/people/ada@example.com"), "https://app.example.com/people/[email]");
  assert.equal(pageAddress("file:///Users/ada/index.html"), undefined);
  assert.ok(pageAddress(`https://app.example.com/${"long path/".repeat(200)}`).length <= 500);
});

test("browsers and systems get short names", () => {
  const chrome = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
  assert.equal(browserName(chrome), "Chrome 143");
  assert.equal(systemName(chrome), "macOS");
  assert.equal(systemName(chrome, 5), "iPadOS");
  assert.equal(browserName(`${chrome} Edg/143.0.0.0`), "Edge 143");
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  assert.equal(browserName(iphone), "Safari 18");
  assert.equal(systemName(iphone), "iOS 18.1");
  const firefox = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
  assert.equal(browserName(firefox), "Firefox 140");
  assert.equal(systemName(firefox), "Windows");
  assert.equal(systemName("Mozilla/5.0 (Linux; Android 15; Pixel 9)"), "Android 15");
  assert.equal(browserName(""), "Other browser");
});

test("details leave out anything unknown", () => {
  const view = { navigator: { userAgent: "", maxTouchPoints: 0, language: "en-GB" }, location: { href: "https://app.example.com/a?b=c" }, innerWidth: 390, innerHeight: 844 };
  assert.deepEqual(collectDetails({}, view), { page: "https://app.example.com/a", browser: "Other browser", system: "Other system", viewport: "390x844", language: "en-GB" });
  assert.equal(collectDetails({ appVersion: 42 }, view).appVersion, "42");
});

test("the five latest errors are kept and repeats count once", () => {
  let list = [];
  for (let index = 0; index < 8; index++) list = addError(list, `Error ${index}`);
  assert.deepEqual(list.map(item => item.message), ["Error 3", "Error 4", "Error 5", "Error 6", "Error 7"]);
  list = addError(list, "Error 4", new Date(0));
  assert.equal(list.length, 5);
  assert.deepEqual(list.at(-1), { message: "Error 4", at: "1970-01-01T00:00:00.000Z" });
});

test("only the two error events are watched, and both stop on cleanup", () => {
  const target = new EventTarget();
  let errors = [];
  const stop = watchErrors(next => { errors = next; }, target);
  const send = (type, values) => target.dispatchEvent(Object.assign(new Event(type), values));
  send("error", { message: "Boom for ada@example.com" });
  send("unhandledrejection", { reason: new Error("Network down") });
  send("unhandledrejection", { reason: { email: "ada@example.com" } });
  assert.deepEqual(errors.map(item => item.message), ["Boom for [email]", "Network down", "Unhandled promise rejection"]);
  stop();
  send("error", { message: "Later" });
  assert.equal(errors.length, 3);
});
