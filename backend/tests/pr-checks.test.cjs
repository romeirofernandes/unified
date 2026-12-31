const test = require("node:test");
const assert = require("node:assert/strict");
const { failures, evidence, scrub } = require("../services/pr-checks");

test("only completed failures on the tracked head contribute bounded diagnostics", async () => {
  const check = { name: "build", id: 42, status: "completed", conclusion: "failure", head_sha: "head", output: { title: "Compile error", summary: "Wrong prop", text: "x".repeat(5000) } };
  const failed = failures({ headSha: "head", requiredCheck: "build" }, [
    check, { ...check, head_sha: "old" }, { ...check, name: "other" }, { ...check, conclusion: "skipped" }, { ...check, status: "in_progress" },
  ], []);
  assert.deepEqual(failed, [check]);
  const calls = [];
  const text = await evidence(async path => {
    calls.push(path);
    return Array(8).fill({ path: "Button.tsx", start_line: 4, message: "Missing label token=hidden", raw_details: "hidden" });
  }, failed);
  assert.deepEqual(calls, ["/check-runs/42/annotations?per_page=5"]);
  assert.match(text, /Compile error\nWrong prop\nx+/);
  assert.equal(text.match(/Button.tsx:4 Missing label/g).length, 5);
  assert.doesNotMatch(text, /hidden/);
  assert.ok((await evidence(async () => [], Array(3).fill(check))).length <= 2400);
});

test("names alone are not evidence and credentials are removed before clipping", async () => {
  const denied = async () => { throw new Error("hidden"); };
  assert.equal(await evidence(denied, [{ name: "build", id: 3 }]), "");
  assert.equal(await evidence(denied, failures({}, [], [{ context: "build", state: "failure", description: "bad syntax" }])), "build\nbad syntax");
  for (const secret of ["ghp_hidden", "github_pat_hidden", "Bearer hidden", "API_KEY='hidden value'", "https://user:hidden@host", "-----BEGIN PRIVATE KEY-----\nhidden", "gsk_hidden"]) {
    assert.doesNotMatch(scrub(secret), /hidden/);
  }
  assert.equal(scrub("x".repeat(155) + "ghp_hidden"), "x".repeat(155) + "[reda");
});

test("URI credentials are scrubbed for arbitrary connection schemes", () => {
  for (const scheme of ["redis", "rediss", "mysql+tcp", "custom-v2.1"]) {
    assert.equal(scrub(`${scheme}://user:hidden@host:123/key`), "[redacted]@host:123/key");
  }
});

test("diagnostics and check names redact provider credentials, flags and signed links", async () => {
  for (const secret of [
    "STRIPE_SECRET_KEY=hidden", "DJANGO_SECRET_KEY=hidden", "PRIVATE_KEY=hidden", "credentialFile: hidden",
    "sk_live_hidden", "whsec_hidden", "glpat-hidden", "https://hooks.slack.com/services/a/b/hidden",
    "https://host/path?X-Amz-Signature=hidden", "https://host/?sig=hidden", "--token hidden",
    "postgres://user:hi/hidden@host/db", "ACCESS_TOKEN_VALUE=hidden", "passwordHash=hidden",
  ]) {
    assert.doesNotMatch(scrub("build " + secret), /hidden/);
    assert.doesNotMatch(await evidence(async () => [], [{ name: secret, output: { summary: "Compilation failed " + secret } }]), /hidden/);
  }
});

test("generic exit codes in output and annotations supply no repair evidence", async () => {
  const check = { id: 1, name: "build", output: { title: "Exit code: 1", summary: "Process completed with exit code 1." } };
  assert.equal(await evidence(async () => [{ message: "Error: Process completed with exit code 1." }], [check]), "");
  check.output.text = "Missing import\nProcess completed with exit code 1.";
  assert.equal(await evidence(async () => [], [check]), "build\nMissing import");
});
