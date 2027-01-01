const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const health = require("../routes/health");

test("health follows the database connection and answers GET and HEAD", async (t) => {
  let state = 1;
  Object.defineProperty(mongoose.connection, "readyState", { configurable: true, get: () => state });
  const server = express().use("/health", health).listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
    delete mongoose.connection.readyState;
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${server.address().port}/health`;

  const up = await fetch(url);
  assert.equal(up.status, 200);
  assert.equal(up.headers.get("cache-control"), "no-store");
  assert.deepEqual(await up.json(), { ok: true });
  assert.equal((await fetch(url, { method: "HEAD" })).status, 200);

  process.env.RENDER_GIT_COMMIT = "0123456789abcdef";
  t.after(() => delete process.env.RENDER_GIT_COMMIT);
  assert.deepEqual(await (await fetch(url)).json(), { ok: true, commit: "0123456" });
  delete process.env.RENDER_GIT_COMMIT;

  for (state of [0, 2, 3]) {
    const down = await fetch(url);
    assert.equal(down.status, 503);
    assert.deepEqual(await down.json(), { ok: false });
  }
});
