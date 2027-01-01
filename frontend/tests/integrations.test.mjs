import assert from "node:assert/strict";
import test from "node:test";
import { firstToShow, statusOf } from "../src/lib/integrations.js";

const settings = {
  slackConnected: true, slackInstallReady: true, slackChannel: "all-unified", slack: { enabled: true, cadence: "daily" },
  discord: {}, email: { enabled: false }, emailReady: true, emailAddress: "owner@example.com", recap: { enabled: true, day: 1 },
};
const status = (id, change, rest) => statusOf(id, { settings: { ...settings, ...change }, ...rest });

test("each integration says in one line whether it works", () => {
  assert.deepEqual(status("slack"), { state: "on", status: "#all-unified, once a day" });
  assert.deepEqual(status("slack", { slack: { enabled: false } }), { state: "off", status: "Paused" });
  assert.deepEqual(status("slack", { slackConnected: false, slackInstallReady: false }), { state: "off", status: "Not available here" });
  assert.equal(status("slack", { slack: { enabled: true, error: "Slack said no" } }).state, "error");
  assert.deepEqual(status("discord"), { state: "off", status: "Not connected" });
  assert.deepEqual(status("email"), { state: "off", status: "Off" });
  assert.deepEqual(status("recap"), { state: "on", status: "Every Monday" });
  assert.deepEqual(status("webhook"), { state: "off", status: "Not connected" });
  assert.equal(status("webhook", { webhookConnected: true, webhook: { enabled: true, host: "example.com", error: "HTTP 500" } }).state, "error");
  assert.equal(status("github").state, "off");
  assert.deepEqual(status("github", {}, { github: { connection: { repository: "owner/repo" } } }), { state: "on", status: "owner/repo" });
  assert.equal(status("editor", {}, { tokens: [{}] }).status, "1 token");
});
test("the page opens on a problem, then on something that works", () => {
  const items = (...states) => states.map((state, id) => ({ id, state }));
  assert.equal(firstToShow(items("off", "on", "error")), 2);
  assert.equal(firstToShow(items("off", "on", "on")), 1);
  assert.equal(firstToShow(items("off", "off")), 0);
});
