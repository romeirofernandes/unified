const test = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const { publicAddress, destination, postWebhook } = require("../services/webhook-http");

test("only public unicast addresses and credential-free https endpoints are allowed", async () => {
  for (const ip of [
    "0.1.2.3", "10.2.3.4", "100.64.0.1", "100.127.255.255", "127.0.0.2", "169.254.169.254",
    "168.63.129.16", "172.31.255.255", "192.0.0.1", "192.0.2.1", "192.88.99.2", "192.168.1.2",
    "198.19.0.2", "198.51.100.1", "203.0.113.1", "224.0.0.1", "255.255.255.255",
    "::", "::1", "::ffff:8.8.8.8", "::ffff:7f00:1", "64:ff9b::808:808", "100::1", "2001::1",
    "2001:20::1", "2001:db8::1", "2002:808:808::1", "3ffe::1", "3fff::1", "fc00::1", "fe80::1", "ff00::1",
  ]) assert.equal(publicAddress(ip), false, ip);
  for (const ip of ["8.8.8.8", "2606:4700:4700::1111"]) assert.ok(publicAddress(ip));
  for (const url of ["http://example.com", "https://example.com:8443", "https://user@example.com",
    "https://127.1", "https://2130706433", "https://[::ffff:808:808]", "https://example.com#fragment"]) {
    await assert.rejects(destination(url, undefined, async () => [{ address: "8.8.8.8" }]));
  }
  await assert.rejects(destination("https://example.com", undefined, async () => [{ address: "8.8.8.8" }, { address: "::1" }]));
});

test("delivery pins the checked address, signs the exact bytes and stops at redirects", async () => {
  const event = { id: "one", type: "feedback.created", text: "café" };
  let calls = 0, destroyed = false;
  const lookup = async () => [{ address: ++calls === 1 ? "8.8.8.8" : "127.0.0.1" }];
  const request = (url, options, receive) => {
    assert.equal(url.hostname, "example.com");
    assert.equal(options.agent, false);
    options.lookup(url.hostname, {}, (error, ip, family) => assert.deepEqual([error, ip, family], [null, "8.8.8.8", 4]));
    return { on() {}, end(body) {
      const headers = options.headers;
      const [, t, sig] = /^t=(\d+),v1=(\w+)$/.exec(headers["X-Unified-Signature"]);
      assert.equal(headers["X-Unified-Delivery"], event.id);
      assert.equal(headers["X-Unified-Event"], event.type);
      assert.equal(sig, createHmac("sha256", "key").update(t + "." + body).digest("hex"));
      receive({ statusCode: 302, destroy() { destroyed = true; } });
    } };
  };
  assert.equal(await postWebhook("https://example.com:443/path", "key", event, { lookup, request }), 302);
  assert.ok(destroyed);
  assert.equal(calls, 1);
  await assert.rejects(postWebhook("https://example.com/path", "key", event, { lookup, request }));
});
