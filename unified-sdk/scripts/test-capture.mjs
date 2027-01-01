// Drives the built widget in a real browser with a fake API: details, screenshots and the report link.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, expect, webkit } from "@playwright/test";
import { createServer } from "vite";

const shots = process.env.CAPTURE_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const host = `
import React from "react";
import { createRoot } from "react-dom/client";
import { UnifiedFeedback } from "/dist/unified-sdk.es.js";
const h = React.createElement;
const block = (id, left, top, props = {}, tag = "div", ...children) => h(tag, { id, key: id, ...props, style: { position: "absolute", left, top, width: 160, height: 40, boxSizing: "border-box", margin: 0, border: 0, background: "rgb(0,200,0)", ...props.style } }, ...children);
function App() {
  const [on, setOn] = React.useState(true);
  window.unmountWidget = () => setOn(false);
  return h("main", null,
    block("plain", 20, 20, { style: { background: "rgb(0,0,200)", color: "white" } }, "div", "Visible page"),
    block("input", 20, 80, { defaultValue: "secret" }, "input"),
    block("area", 20, 140, { defaultValue: "secret" }, "textarea"),
    block("select", 20, 200, {}, "select", h("option", null, "secret")),
    block("editable", 20, 260, { contentEditable: true, suppressContentEditableWarning: true }, "div", "secret"),
    block("marked", 20, 320, { "data-unified-private": "" }, "div", "secret"),
    block("custom", 20, 380, { className: "account" }, "div", "secret"),
    block("frame", 20, 440, { srcDoc: "secret" }, "iframe"),
    block("shadow", 20, 500),
    block("sealed", 20, 560, {}, "sealed-card"),
    on && h(UnifiedFeedback, { projectId: "test", apiUrl: "https://feedback.test", appVersion: "4.2.0", privateSelector: ".account" }));
}
customElements.define("sealed-card", class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: "closed" }).innerHTML = "<input value=secret>"; } });
createRoot(document.getElementById("root")).render(h(React.StrictMode, null, h(App)));
requestAnimationFrame(function ready() {
  const box = document.getElementById("shadow");
  if (!box) return requestAnimationFrame(ready);
  box.attachShadow({ mode: "open" }).innerHTML = '<input value="secret" style="width:160px;height:40px;box-sizing:border-box;border:0;background:rgb(0,200,0)">';
});`;
const server = await createServer({
  root: path.resolve(import.meta.dirname, ".."), configFile: false, logLevel: "error",
  server: { host: "127.0.0.1", port: 4180, strictPort: true }, optimizeDeps: { entries: [], include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime"] },
  plugins: [{
    name: "host-page",
    resolveId: id => id === "/entry.js" ? "\0entry.js" : null,
    load: id => id === "\0entry.js" ? host : null,
    configureServer: ({ middlewares }) => { middlewares.use("/host", (_, response) => { response.setHeader("Content-Type", "text/html"); response.end('<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;min-height:1400px"><div id="root"></div><script type="module" src="/entry.js"></script></body></html>'); }); },
  }],
});
await server.listen();

const both = { details: true, screenshot: true };
const browsers = [];
async function open({ engine = chromium, args = [], capture = both, reply = { id: "saved", reportUrl: "https://unified.example.com/r/abc" }, status = 201, theme = "light", ...options } = {}) {
  const browser = await engine.launch({
    executablePath: engine === chromium ? process.env.CAPTURE_CHROMIUM : process.env.CAPTURE_WEBKIT,
    ...(engine === chromium && { args, ...(!process.env.CAPTURE_CHROMIUM && { channel: "chromium" }) }),
  });
  browsers.push(browser);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: theme, reducedMotion: "reduce", ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const sent = [], errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("https://feedback.test/**", route => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (route.request().method() === "GET") return route.fulfill({ headers, json: { name: "Help us improve", theme, appearance: { preset: "unified" }, ...(capture && { capture }), fields: [{ _id: "message", type: "textarea", label: "What could we do better?", required: true }] } });
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status, headers, json: reply });
  });
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.goto("http://127.0.0.1:4180/host/deep?invite=abc#part");
  await page.getByRole("button", { name: "Open feedback form" }).waitFor();
  const button = name => page.getByRole("button", { name, exact: true });
  const shot = async name => { if (!shots) return; await page.waitForTimeout(450); await page.screenshot({ path: path.join(shots, `${name}.png`) }); };
  const start = async () => { await button("Open feedback form").click(); await page.getByRole("textbox", { name: "What could we do better?" }).fill("The export never finishes."); };
  return { page, sent, errors, button, shot, start, close: () => browser.close() };
}
// Reads colours out of the picture that was really sent.
const readPicture = (page, dataUrl, points) => page.evaluate(async ([url, list]) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
  const paint = canvas.getContext("2d");
  paint.drawImage(image, 0, 0);
  return { width: image.width, height: image.height, colors: list.map(([x, y]) => [...paint.getImageData(Math.round(x * image.width), Math.round(y * image.height), 1, 1).data].slice(0, 3)) };
}, [dataUrl, points]);
const isCover = color => color.every((value, index) => Math.abs(value - [38, 38, 42][index]) < 16);
const thisTab = ["--auto-accept-this-tab-capture"];
const drag = async (page, from, to) => {
  const stage = await page.locator(".uf-stage").boundingBox();
  const at = ([x, y]) => [stage.x + stage.width * x, stage.y + stage.height * y];
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 5 });
  await page.mouse.up();
};

const scenarios = {};
for (const theme of ["light", "dark"]) {
  scenarios[`capture, ${theme}`] = async () => {
    const { page, sent, errors, button, shot, start, close } = await open({ args: thisTab, theme, reducedMotion: theme === "dark" ? "no-preference" : "reduce" });
    await page.evaluate(() => {
      window.dispatchEvent(new ErrorEvent("error", { message: "Export failed for ada@example.com at https://api.example.com/export?token=abc" }));
    });
    await start();
    const include = page.getByRole("checkbox", { name: "Includes page, browser and error details" });
    await expect(include).toBeChecked();
    await button("View the details").click();
    await expect(page.locator(".uf-details")).toContainText("Export failed for [email] at https://api.example.com/export");
    await expect(page.locator(".uf-details")).toContainText("http://127.0.0.1:4180/host/deep");
    await shot(`${theme}-details`);
    await button("Hide the details").click();
    await button("Add a screenshot").click();
    const editor = page.getByRole("dialog", { name: "Check your screenshot" });
    await editor.waitFor({ timeout: 15000 });
    await expect(page.locator("[popover]")).toHaveCount(0);
    assert.equal(await page.locator("[data-unified-feedback-host]").evaluate(el => el.style.visibility), "");
    await drag(page, [0.5, 0.2], [0.7, 0.4]);
    await expect(button("Remove cover 1")).toBeVisible();
    await shot(`${theme}-editor`);
    await button("Clear covers").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".uf-cover")).toHaveCount(0);
    await expect(button("Add cover")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(button("Remove cover 1")).toBeFocused();
    const before = await page.locator(".uf-cover").boundingBox();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowDown");
    const after = await page.locator(".uf-cover").boundingBox();
    assert.ok(after.x > before.x && after.height > before.height);
    await page.keyboard.press("Delete");
    await expect(page.locator(".uf-cover")).toHaveCount(0);
    await drag(page, [0.5, 0.2], [0.7, 0.4]);
    await button("Use screenshot").click();
    await expect(page.getByText("Screenshot added")).toBeVisible();
    await expect(button("Check or cover the screenshot")).toBeFocused();
    await shot(`${theme}-attached`);
    await button("Check or cover the screenshot").click();
    await expect(button("Remove cover 1")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(editor).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Feedback form" })).toBeVisible();
    await button("Send feedback").click();
    await expect(page.getByText("Thank you!")).toBeVisible();
    assert.equal(sent.length, 1);
    const { context, screenshot } = sent[0];
    assert.equal(context.page, "http://127.0.0.1:4180/host/deep");
    assert.equal(context.appVersion, "4.2.0");
    assert.equal(context.errors[0].message, "Export failed for [email] at https://api.example.com/export");
    assert.match(screenshot, /^data:image\/webp;base64,/);
    assert.ok(Buffer.from(screenshot.split(",")[1], "base64").length <= 1_000_000);
    const inner = ([x, y]) => [(x - 10) / 1260, (y - 10) / 780];
    const hidden = [80, 140, 200, 260, 320, 380, 440, 500, 560].flatMap(top => [[24, top + 4], [100, top + 20], [176, top + 36]]);
    const picture = await readPicture(page, screenshot, [...hidden.map(inner), [0.6, 0.3], inner([150, 50]), [0.4, 0.9], inner([1180, 760])]);
    hidden.forEach((spot, index) => assert.ok(isCover(picture.colors[index]), `${spot} must be covered, was ${picture.colors[index]}`));
    assert.ok(isCover(picture.colors[hidden.length]), "The dragged cover is part of the picture");
    assert.ok(picture.colors[hidden.length + 1][2] > 150, "The page itself is visible");
    for (const color of picture.colors.slice(-2)) assert.ok(color.every(value => value > 240), "The widget is not in the picture");
    const follow = page.getByRole("link", { name: /Follow your report/ });
    await expect(follow).toBeFocused();
    assert.equal(await follow.getAttribute("href"), "https://unified.example.com/r/abc");
    assert.equal(await follow.getAttribute("target"), "_blank");
    await shot(`${theme}-sent`);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await button("Copy link").click();
    await expect(button("Link copied")).toBeVisible();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "https://unified.example.com/r/abc");
    await page.mouse.click(600, 100);
    await page.waitForTimeout(2300);
    await expect(follow).toBeVisible();
    await button("Done").click();
    await expect(follow).toHaveCount(0);
    assert.deepEqual(errors, []);
    await close();
  };
}
scenarios["refusal"] = async () => {
    // A private area that never holds still cannot be covered for certain.
    const { page, button, start, shot, close } = await open({ args: thisTab });
    await page.addStyleTag({ content: "@keyframes slide { to { transform: translateX(300px); } } #marked { animation: slide 1s linear infinite alternate; }" });
    await start();
    await button("Add a screenshot").click();
    await expect(page.getByRole("alert")).toContainText("kept moving", { timeout: 9000 });
    await expect(button("Choose a picture instead")).toBeVisible();
    await shot("refused");
    await close();
  };
for (const [name, engine] of [["chromium", chromium], ["webkit", webkit]]) {
  scenarios[`phone, ${name}`] = async () => {
    // Phones have no screen capture, so they pick a picture and cover it by hand.
    const { page, sent, button, start, shot, close } = await open({ engine, theme: engine === chromium ? "dark" : "light", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await page.addInitScript(() => { Object.defineProperty(MediaDevices.prototype, "getDisplayMedia", { value: undefined }); });
    await page.reload();
    await start();
    await button("View the details").click();
    await shot(`phone-${name}-details`);
    const picture = Buffer.from(await page.evaluate(() => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 1170, height: 2532 });
      const paint = canvas.getContext("2d");
      paint.fillStyle = "#f4f4f5"; paint.fillRect(0, 0, 1170, 2532);
      paint.fillStyle = "#3056d3"; paint.fillRect(80, 200, 1010, 300);
      paint.fillStyle = "#222"; paint.font = "64px sans-serif"; paint.fillText("Orders", 80, 140); paint.fillText("Export is still running", 80, 640);
      return canvas.toDataURL("image/png").split(",")[1];
    }), "base64");
    const choosing = page.waitForEvent("filechooser");
    await button("Add a screenshot").click();
    await (await choosing).setFiles({ name: "orders.png", mimeType: "image/png", buffer: picture });
    await expect(page.getByText("Nothing is covered yet.")).toBeVisible();
    await drag(page, [0.1, 0.1], [0.9, 0.18]);
    await expect(button("Remove cover 1")).toBeVisible();
    await shot(`phone-${name}-editor`);
    assert.equal(await page.evaluate(() => innerWidth), 390);
    assert.equal(await page.locator(".uf-editor").evaluate(el => el.scrollWidth > el.clientWidth), false);
    await button("Use screenshot").click();
    await expect(page.getByText("Screenshot added")).toBeVisible();
    await shot(`phone-${name}-attached`);
    await button("Send feedback").click();
    await expect(page.getByRole("link", { name: /Follow your report/ })).toBeVisible();
    await shot(`phone-${name}-sent`);
    assert.match(sent[0].screenshot, name === "webkit" ? /^data:image\/(jpeg|webp);/ : /^data:image\/webp;/);
    const result = await readPicture(page, sent[0].screenshot, [[0.5, 0.14]]);
    assert.ok(isCover(result.colors[0]) && result.height === 1920);
    await close();
  };
}
scenarios["left out"] = async () => {
    // Left out means left out, and a removed screenshot is gone.
    const { page, sent, button, start, close } = await open({ args: thisTab });
    await start();
    await page.getByRole("checkbox", { name: "Includes page, browser and error details" }).press("Space");
    await button("Add a screenshot").click();
    await button("Use screenshot").click({ timeout: 15000 });
    await button("Remove the screenshot").click();
    await expect(button("Add a screenshot")).toBeFocused();
    await button("Send feedback").click();
    await expect(page.getByText("Thank you!")).toBeVisible();
    assert.deepEqual(Object.keys(sent[0]), ["formAnswers"]);
    await close();
  };
scenarios["failed cover"] = async () => {
    // Covers that could not be saved must never leave the older, less covered picture ready to send.
    const { page, sent, button, start, close } = await open({ args: thisTab });
    await start();
    await button("Add a screenshot").click();
    await button("Use screenshot").click({ timeout: 15000 });
    await button("Check or cover the screenshot").click();
    await button("Add cover").click();
    await page.evaluate(() => { window.encode = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (done) { done(null); }; });
    await button("Use screenshot").click();
    await expect(page.getByRole("dialog", { name: "Check your screenshot" }).getByRole("alert")).toBeVisible();
    await expect(button("Remove cover 1")).toBeVisible();
    // Errors after the form opened stay out of what was already shown.
    await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = window.encode; window.dispatchEvent(new ErrorEvent("error", { message: "Too late" })); });
    await button("Use screenshot").click();
    await button("Send feedback").click();
    await expect(page.getByText("Thank you!")).toBeVisible();
    const picture = await readPicture(page, sent[0].screenshot, [[0.5, 0.5]]);
    assert.ok(isCover(picture.colors[0]), "The new cover is in the picture");
    assert.equal(sent[0].context.errors, undefined);
    await close();
  };
scenarios["older backend"] = async () => {
    // An older backend sends neither field. Nothing new may appear and the panel still closes itself.
    const { page, sent, button, start, shot, close } = await open({ capture: null, reply: { id: "saved" } });
    await page.evaluate(() => window.dispatchEvent(new ErrorEvent("error", { message: "Ignored" })));
    await start();
    await expect(page.locator(".uf-extra")).toHaveCount(0);
    await button("Send feedback").click();
    await expect(button("Done")).toBeVisible();
    await expect(page.getByRole("link")).toHaveCount(0);
    await shot("old-backend-sent");
    await page.getByRole("dialog").waitFor({ state: "detached", timeout: 4000 });
    assert.deepEqual(sent[0], { formAnswers: { message: "The export never finishes." } });
    await close();
  };
scenarios["unsafe link and cleanup"] = async () => {
    const { page, button, start, close } = await open({ capture: { details: true, screenshot: false }, reply: { id: "saved", reportUrl: "javascript:alert(1)" } });
    await page.evaluate(() => {
      const remove = window.removeEventListener.bind(window);
      window.stopped = [];
      window.removeEventListener = (type, ...rest) => { window.stopped.push(type); return remove(type, ...rest); };
    });
    await start();
    await expect(button("Add a screenshot")).toHaveCount(0);
    await button("Send feedback").click();
    await expect(button("Done")).toBeVisible();
    await expect(page.getByRole("link")).toHaveCount(0);
    await page.evaluate(() => window.unmountWidget());
    await expect.poll(() => page.evaluate(() => ["error", "unhandledrejection"].every(type => window.stopped.includes(type)))).toBe(true);
    await close();
  };

for (const [name, engine] of [["chromium", chromium], ["webkit", webkit]]) {
  scenarios[`pins, ${name}`] = async () => {
    const { page, sent, errors, button, start, shot, close } = await open({ engine, theme: engine === chromium ? "light" : "dark", capture: { ...both, pins: true } });
    await page.evaluate(() => {
      window.fired = [];
      for (const type of ["pointerdown", "mousedown", "click", "submit"]) {
        document.addEventListener(type, event => {
          if (!event.composedPath().some(node => node.classList?.contains("uf-pin-tools") || node.classList?.contains("uf-position"))) window.fired.push(type);
        }, true);
      }
      document.querySelector("#plain").dataset.testid = "headline";
      document.querySelector("main").style.minHeight = "650px";
      document.querySelector("#custom").id = "radix-12345";
      document.querySelector("#root").append(document.createElement("form"));
      Object.defineProperty(navigator, "clipboard", { value: { writeText: value => { window.copied = value; } } });
    });
    await start();
    const point = button("Point at something");
    const comment = page.getByRole("textbox", { name: "Pin comment" });
    await point.click();
    assert.equal(await page.evaluate(() => document.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))), false);
    await page.mouse.move(60, 40);
    await expect(page.locator(".uf-pin-outline")).toHaveText("App");
    await shot("pins-" + name + "-hover");
    await page.mouse.click(60, 40);
    await comment.fill("Move the heading");
    await page.locator(".uf-pin-comment summary").click();
    await shot("pins-" + name + "-comment");
    await button("Add pin").click();
    await expect(point).toBeFocused();
    const marker = page.locator(".uf-pin-layer > .uf-pin-number");
    await expect(marker).toBeVisible();
    await page.evaluate(() => window.scrollBy(0, 100));
    await expect.poll(async () => (await marker.boundingBox()).y).toBe(-88);
    await page.evaluate(() => window.scrollTo(0, 0));
    await point.press("Enter");
    await page.keyboard.press("Escape");
    await expect(point).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    const outline = page.locator(".uf-pin-outline");
    await expect(outline).toHaveCSS("width", "160px");
    await page.keyboard.press("ArrowUp");
    await expect(outline).toHaveCSS("width", "1280px");
    await page.keyboard.press("ArrowDown");
    await expect(outline).toHaveCSS("width", "160px");
    await page.keyboard.press("Enter");
    await expect(comment).toBeFocused();
    await page.keyboard.type("Second comment");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await button("Edit pin 2").click();
    await comment.fill("Edited");
    await button("Save changes").click();
    await button("Copy").click();
    assert.match(await page.evaluate(() => window.copied), /Edited/);
    const positions = await marker.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().left));
    assert.equal(new Set(positions).size, 2);
    await shot("pins-" + name + "-list");
    await button("Remove pin 2").click();
    for (const y of [100, 160, 220, 280, 340, 400, 460, 520, 580]) {
      await point.click();
      await page.mouse.click(60, y);
      await comment.fill("Check this");
      await button("Add pin").click();
    }
    assert.deepEqual(await page.evaluate(() => window.fired), []);
    await button("Send feedback").click();
    await expect(button("Done")).toBeVisible();
    const [first, ...rest] = sent[0].pins;
    assert.equal(first.note, "Move the heading");
    assert.equal(first.text, "Visible page");
    assert.equal(first.selector, '[data-testid="headline"]');
    assert.equal(first.page, "http://127.0.0.1:4180/host/deep");
    assert.equal(rest.length, 9);
    assert.ok(!rest[5].selector.includes("radix"));
    assert.equal(await page.evaluate(selector => document.querySelectorAll(selector).length, rest[5].selector), 1);
    assert.ok(rest.every(pin => pin.text === ""));
    assert.ok(!JSON.stringify(sent[0]).includes("secret"));
    assert.deepEqual(errors, []);
    await close();
  };
  scenarios[`pins phone, ${name}`] = async () => {
    const { page, button, start, shot, close } = await open({ engine, capture: { pins: true }, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await start();
    await button("Point at something").tap();
    await page.touchscreen.tap(60, 40);
    await expect(button("Pick this")).toBeEnabled();
    await shot("pins-phone-" + name);
    await page.touchscreen.tap(60, 40);
    await page.getByRole("textbox", { name: "Pin comment" }).fill("Phone feedback");
    await shot("pins-phone-" + name + "-comment");
    await button("Add pin").tap();
    await button("Point at something").tap();
    await page.evaluate(() => window.unmountWidget());
    await expect(page.locator(".uf-pin-layer")).toHaveCount(0);
    await page.locator("#input").tap();
    await expect(page.locator("#input")).toBeFocused();
    await close();
  };
}

const only = process.argv[2];
const queue = Object.entries(scenarios).filter(([name]) => !only || name.includes(only));
const failed = [];
async function work() {
  for (let next; (next = queue.shift());) {
    const [name, run] = next, began = Date.now();
    try { await run(); console.log(`pass ${name} (${Date.now() - began} ms)`); } catch (error) { failed.push(name); console.error(`FAIL ${name}\n${error.stack}`); }
  }
}
try { await Promise.all([work(), work(), work(), work()]); } finally {
  for (const browser of browsers) await browser.close().catch(() => {});
  await server.close();
}
if (failed.length) process.exitCode = 1;
