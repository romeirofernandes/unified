const test = require("node:test");
const assert = require("node:assert/strict");
const { generateKeyPairSync, verify } = require("node:crypto");
const github = require("../services/pr-github");
const originalFetch = global.fetch;
const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const settings = { GITHUB_APP_ID: "123", GITHUB_APP_SLUG: "unified-test", GITHUB_APP_CLIENT_ID: "client", GITHUB_APP_CLIENT_SECRET: "test-only", GITHUB_APP_CALLBACK_URL: "http://localhost/github/callback", GITHUB_APP_PRIVATE_KEY: keys.privateKey.export({ type: "pkcs8", format: "pem" }) };
const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
test.before(() => Object.assign(process.env, settings));
test.after(() => { global.fetch = originalFetch; for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
test("installation tokens are short-lived JWT-authenticated and scoped to one repository", async () => {
  let calls = 0;
  global.fetch = async (url, options) => {
    calls++;
    if (url.endsWith("/access_tokens")) {
      const token = options.headers.Authorization.slice(7); const [header, payload, signature] = token.split(".");
      assert.equal(verify("RSA-SHA256", Buffer.from(`${header}.${payload}`), keys.publicKey, Buffer.from(signature, "base64url")), true);
      const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
      assert.equal(claims.iss, "123"); assert.ok(claims.exp - claims.iat <= 600);
      assert.deepEqual(JSON.parse(options.body).repository_ids, [44]);
      assert.deepEqual(JSON.parse(options.body).permissions, { contents: "write", pull_requests: "write", checks: "read", statuses: "read" });
      return Response.json({ token: "installation-test-token" });
    }
    assert.equal(options.headers.Authorization, "Bearer installation-test-token");
    return Response.json({ id: 44, archived: false });
  };
  await github.repositoryClient({ repository: "owner/repo", repositoryId: 44, installationId: 9 });
  assert.equal(calls, 2);
});
test("OAuth requires user write access and an installation of our own app on that repo", async () => {
  const requested = [];
  global.fetch = async (url, options) => {
    requested.push(url);
    if (url === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "user-test-token" });
    if (url === "https://api.github.com/repos/owner/repo") return Response.json({ id: 44, full_name: "owner/repo", default_branch: "main", permissions: { push: true } });
    if (url.includes("/user/installations?")) return Response.json({ installations: [{ id: 9, app_id: 999 }, { id: 10, app_id: 123 }] });
    if (url.includes("/user/installations/10/repositories?")) return Response.json({ repositories: [{ id: 44 }] });
    if (url.endsWith("/access_tokens")) { assert.match(url, /installations\/10\//); return Response.json({ token: "installation-test-token" }); }
    throw new Error(`Unexpected ${url} ${options.method}`);
  };
  const result = await github.exchange("code", "owner/repo");
  assert.equal(result.installationId, 10); assert.equal(result.repositoryId, 44);
  assert.ok(!requested.some(url => url.includes("/user/installations/9/")));
  global.fetch = async url => url.includes("access_token") ? Response.json({ access_token: "user-test-token" }) : Response.json({ id: 44, permissions: { push: false } });
  await assert.rejects(() => github.exchange("code", "owner/repo"), /write access/);
});
test("provider errors never expose response credentials or accept API URL overrides", async () => {
  global.fetch = async () => Response.json({ message: "secret-provider-response" }, { status: 403 });
  await assert.rejects(() => github.request("/repos/owner/repo", "token"), error => error.status === 502 && !error.message.includes("secret-provider-response"));
  await assert.rejects(() => github.request("//attacker.invalid/path", "token"), /Invalid GitHub/);
  const auth = github.authorization();
  assert.match(auth.state, /^[a-f0-9]{64}$/); assert.equal(new URL(auth.url).origin, "https://github.com");
});
test("GitHub authorization lists every writable repository granted to this app", async () => {
  global.fetch = async url => {
    if (url === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "user-test-token" });
    if (url.includes("/user/installations?")) return Response.json({ installations: [{ id: 10, app_id: 123 }] });
    if (url.includes("/user/installations/10/repositories?")) return Response.json({ repositories: [
      { id: 1, full_name: "owner/first", default_branch: "main", permissions: { push: true } },
      { id: 2, full_name: "owner/second", default_branch: "main", permissions: { push: true } },
      { id: 3, full_name: "owner/readonly", default_branch: "main", permissions: { push: false } },
    ] });
    throw new Error("Unexpected request");
  };
  const result = await github.exchange("code");
  assert.deepEqual(result.repositories.map(item => item.repository), ["owner/first", "owner/second"]);
  assert.ok(result.repositories.every(item => item.installationId === 10));
});

test("source is read in bulk by saved id from the connected repository only", async () => {
  let databaseId = 44;
  const shas = ["a".repeat(40), "b".repeat(40), "c".repeat(40)];
  global.fetch = async (url, options) => {
    if (url.endsWith("/access_tokens")) return Response.json({ token: "fixture-token" });
    if (url.endsWith("/repos/owner/repo")) return Response.json({ id: 44 });
    const { query, variables } = JSON.parse(options.body);
    assert.deepEqual(variables, { owner: "owner", name: "repo" });
    assert.ok(shas.every(sha => query.includes(sha)));
    return Response.json({ data: { repository: { databaseId, f0: { text: "one", isTruncated: false }, f1: { text: "cut", isTruncated: true }, f2: null } } });
  };
  const { texts } = await github.repositoryClient({ repository: "owner/repo", repositoryId: 44, installationId: 9 });
  assert.deepEqual([...await texts(shas)], [[shas[0], "one"]]);
  await assert.rejects(() => texts(['x") { evil }']), /Invalid source/);
  databaseId = 45;
  await assert.rejects(() => texts(shas), /could not return/);
});
test("repair publication compares the exact old oid and rejects GraphQL conflicts", async () => {
  const beforeOid = "a".repeat(40), afterOid = "b".repeat(40);
  let conflict = true;
  global.fetch = async (url, options) => {
    if (url.endsWith("/access_tokens")) return Response.json({ token: "fixture-token" });
    if (url.endsWith("/repos/owner/repo")) return Response.json({ id: 44, node_id: "fixture-id" });
    assert.equal(url, "https://api.github.com/graphql");
    const body = JSON.parse(options.body);
    assert.match(body.query, /updateRefs/);
    assert.deepEqual(body.variables.input, { repositoryId: "fixture-id", refUpdates: [
      { name: "refs/heads/unified/fix-test", beforeOid, afterOid, force: false },
    ] });
    return Response.json(conflict ? { errors: [{ message: "stale ref" }] } : { data: { updateRefs: { clientMutationId: null } } });
  };
  const { updateBranch } = await github.repositoryClient({ repository: "owner/repo", repositoryId: 44, installationId: 9 });
  await assert.rejects(() => updateBranch("unified/fix-test", beforeOid, afterOid), /did not confirm/);
  conflict = false;
  await updateBranch("unified/fix-test", beforeOid, afterOid);
});
test("only an installation on the person's own account is marked as theirs", async () => {
  global.fetch = async url => {
    if (url === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "user-test-token" });
    if (url === "https://api.github.com/user") return Response.json({ id: 5 });
    if (url.includes("/user/installations?")) return Response.json({ installations: [{ id: 10, app_id: 123, account: { id: 5, type: "User" } }, { id: 11, app_id: 123, account: { id: 6, type: "User" } }, { id: 12, app_id: 123, account: { id: 5, type: "Organization" } }] });
    const id = Number(url.match(/installations\/(\d+)\/repositories/)?.[1]);
    if (id) return Response.json({ repositories: [{ id, full_name: `owner/repo-${id}`, default_branch: "main", permissions: { push: true } }] });
    throw new Error("Unexpected request");
  };
  const { repositories } = await github.exchange("code");
  assert.deepEqual(repositories.map(item => [item.installationId, item.personal]), [[10, true], [11, false], [12, false]]);
});
test("listing an installation uses a read-only token and leaves archived repositories out", async () => {
  global.fetch = async (url, options) => {
    if (url.endsWith("/app/installations/10/access_tokens")) { assert.deepEqual(JSON.parse(options.body), { permissions: { metadata: "read" } }); return Response.json({ token: "list-token" }); }
    assert.match(url, /\/installation\/repositories\?per_page=100&page=1$/); assert.equal(options.headers.Authorization, "Bearer list-token");
    return Response.json({ repositories: [{ id: 1, full_name: "owner/first", default_branch: "main" }, { id: 2, full_name: "owner/old", archived: true }] });
  };
  assert.deepEqual(await github.installationRepositories(10), [{ repository: "owner/first", repositoryId: 1, installationId: 10, defaultBranch: "main", personal: true }]);
});
