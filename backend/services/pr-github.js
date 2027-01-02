const { createSign, randomBytes, createHash } = require("node:crypto");
const { fail, repositoryName } = require("./pr-policy");
const API = "https://api.github.com";
function configured() { return !!(process.env.GITHUB_APP_ID && process.env.GITHUB_APP_CLIENT_ID && process.env.GITHUB_APP_CLIENT_SECRET && process.env.GITHUB_APP_PRIVATE_KEY && process.env.GITHUB_APP_SLUG && process.env.GITHUB_APP_CALLBACK_URL); }
const stateHash = value => createHash("sha256").update(value).digest("hex");
function authorization(existingState) {
  if (!configured()) throw fail("GitHub App connection is not configured on this server.", 503);
  const state = existingState || randomBytes(32).toString("hex");
  if (!/^[a-f0-9]{64}$/.test(state)) throw fail("Invalid authorization state.");
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", process.env.GITHUB_APP_CLIENT_ID);
  url.searchParams.set("redirect_uri", process.env.GITHUB_APP_CALLBACK_URL);
  url.searchParams.set("state", state);
  return { state, url: url.toString() };
}
async function request(path, token, { method = "GET", body, allow404 = false } = {}) {
  if (!path.startsWith("/") || path.startsWith("//")) throw fail("Invalid GitHub API path.");
  const response = await fetch(`${API}${path}`, { method, redirect: "error", signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (allow404 && response.status === 404) { await response.body?.cancel(); return null; }
  if (!response.ok) { await response.body?.cancel(); throw fail(response.status === 401 || response.status === 403 ? "GitHub access was denied. Check the app permissions and reconnect the repository." : response.status === 429 ? "GitHub is rate limited. Try again later." : "GitHub could not complete this operation. Refresh the run before retrying.", 502); }
  if (response.status === 204) return null;
  const chunks = []; let bytes = 0;
  const tree = method === "GET" && path.includes("/git/trees/");
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > (tree ? 16 : 2) * 1024 * 1024) throw Object.assign(fail("This repository response exceeds the supported size."), { code: tree ? "tree_limit" : "response_limit" });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const payload = [Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url"), Buffer.from(JSON.stringify({ iat: now - 30, exp: now + 540, iss: process.env.GITHUB_APP_ID })).toString("base64url")].join(".");
  const signer = createSign("RSA-SHA256"); signer.update(payload); signer.end();
  return `${payload}.${signer.sign(process.env.GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, "\n"), "base64url")}`;
}
async function installationToken(installationId, repositoryId) {
  if (!configured()) throw fail("GitHub App connection is not configured on this server.", 503);
  const data = await request(`/app/installations/${installationId}/access_tokens`, jwt(), { method: "POST", body: { repository_ids: [repositoryId], permissions: { contents: "write", pull_requests: "write", checks: "read", statuses: "read" } } });
  return data.token;
}
async function exchange(code, repository) {
  if (repository) repositoryName(repository);
  const response = await fetch("https://github.com/login/oauth/access_token", { method: "POST", redirect: "error", signal: AbortSignal.timeout(20000), headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify({ client_id: process.env.GITHUB_APP_CLIENT_ID, client_secret: process.env.GITHUB_APP_CLIENT_SECRET, code, redirect_uri: process.env.GITHUB_APP_CALLBACK_URL }) });
  const auth = await response.json();
  if (!response.ok || !auth.access_token) throw fail("GitHub authorization failed. Start the connection again.");
  const userToken = auth.access_token;
  const selected = repository ? await request(`/repos/${repository}`, userToken) : null;
  if (selected && (!selected.permissions?.push || selected.archived || selected.disabled)) throw fail("Choose an active repository where you have write access.");
  // Only an installation on the person's own account can be listed later without them.
  // A collaborator can open someone else's installation, which may hold repositories they cannot see.
  let me;
  const isPersonal = async ({ account }) => {
    if (account?.type !== "User" || !account.id) return false;
    me ??= (await request("/user", userToken).catch(() => null))?.id || 0;
    return me === account.id;
  };
  const catalog = [];
  for (let page = 1; page <= 5; page++) {
    const list = await request(`/user/installations?per_page=100&page=${page}`, userToken);
    for (const installation of list.installations || []) {
      if (String(installation.app_id) !== String(process.env.GITHUB_APP_ID) || installation.suspended_at) continue;
      const personal = await isPersonal(installation);
      for (let repoPage = 1; repoPage <= 10; repoPage++) {
        const repositories = await request(`/user/installations/${installation.id}/repositories?per_page=100&page=${repoPage}`, userToken);
        for (const item of repositories.repositories || []) {
          if (selected && item.id !== selected.id) continue;
          if (item.archived || item.disabled) continue;
          // GitHub returns the user's effective permissions here. Older payloads need an explicit read.
          const repo = item.permissions ? item : await request(`/repos/${item.full_name || selected?.full_name}`, userToken);
          if (!repo.permissions?.push || repo.archived || repo.disabled) continue;
          const entry = { repository: repositoryName(repo.full_name), repositoryId: repo.id, installationId: installation.id, defaultBranch: repo.default_branch, personal };
          if (selected && repo.id === selected.id) {
            const token = await installationToken(installation.id, repo.id);
            const allowed = await request(`/repos/${repo.full_name}`, token);
            if (allowed.id !== repo.id) throw fail("Repository identity changed. Reconnect it.");
            return entry;
          }
          catalog.push(entry);
          if (catalog.length >= 200) return { repositories: catalog };
        }
        if ((repositories.repositories || []).length < 100) break;
      }
    }
    if ((list.installations || []).length < 100) break;
  }
  if (!selected && catalog.length) return { repositories: catalog };
  throw Object.assign(fail("Give the GitHub App access to your repositories, then refresh the repository list."), { code: "GITHUB_INSTALL_REQUIRED" });
}

/** Lists what an installation can reach today. Call it only for installations proven to be the person's own. */
async function installationRepositories(installationId) {
  if (!configured()) throw fail("GitHub App connection is not configured on this server.", 503);
  const { token } = await request(`/app/installations/${installationId}/access_tokens`, jwt(), { method: "POST", body: { permissions: { metadata: "read" } } });
  const found = [];
  for (let page = 1; page <= 10 && found.length < 200; page++) {
    const list = (await request(`/installation/repositories?per_page=100&page=${page}`, token)).repositories || [];
    for (const repo of list) if (!repo.archived && !repo.disabled) found.push({ repository: repositoryName(repo.full_name), repositoryId: repo.id, installationId, defaultBranch: repo.default_branch, personal: true });
    if (list.length < 100) break;
  }
  return found.slice(0, 200);
}

async function repositoryClient(connection) {
  const token = await installationToken(connection.installationId, connection.repositoryId);
  const root = `/repos/${repositoryName(connection.repository)}`;
  const api = (path, options) => request(root + path, token, options);
  const repo = await api("");
  if (repo.id !== connection.repositoryId || repo.archived || repo.disabled) throw fail("Repository identity or availability changed. Reconnect it.");
  // A non-forced REST update can still overwrite a human reset to an
  // ancestor. Check the old OID atomically with the branch update.
  async function updateBranch(branch, beforeOid, afterOid) {
    if (!repo.node_id || !/^[a-f0-9]{40}$/.test(afterOid) || /^0+$/.test(afterOid) || !/^[a-f0-9]{40}$/.test(beforeOid)) throw fail("Invalid repair commit or repository.");
    const result = await request("/graphql", token, { method: "POST", body: {
      query: "mutation Repair($input: UpdateRefsInput!) { updateRefs(input: $input) { clientMutationId } }",
      variables: { input: { repositoryId: repo.node_id, refUpdates: [
        { name: `refs/heads/${branch}`, beforeOid, afterOid, force: false },
      ] } },
    } });
    if (result.errors?.length || !result.data?.updateRefs) throw fail("GitHub did not confirm the branch update. Review the latest draft commit.");
  }
  async function search(term) {
    if (!/^[a-z0-9]{3,60}$/i.test(term)) return [];
    const q = encodeURIComponent(`${term} repo:${connection.repository}`);
    const result = await request(`/search/code?q=${q}&per_page=20`, token);
    return result.items.filter(item => item.repository?.id === repo.id).map(item => item.path);
  }
  // Many files in one request. Ids come from the saved tree, so this is the same commit everything else uses.
  async function texts(shas) {
    if (!shas.length || shas.length > 100 || !shas.every(sha => /^[a-f0-9]{40}$/.test(sha))) throw fail("Invalid source request.");
    const [owner, name] = connection.repository.split("/");
    const result = await request("/graphql", token, { method: "POST", body: {
      query: `query Source($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { databaseId ${shas.map((sha, index) => `f${index}: object(oid: "${sha}") { ... on Blob { text isTruncated } }`).join(" ")} } }`,
      variables: { owner, name },
    } });
    const source = result.data?.repository;
    if (source?.databaseId !== repo.id) throw fail("GitHub could not return the source for searching.");
    return new Map(shas.flatMap((sha, index) => typeof source[`f${index}`]?.text === "string" && !source[`f${index}`].isTruncated ? [[sha, source[`f${index}`].text]] : []));
  }
  return { api, repo, updateBranch, search, texts };
}
module.exports = { configured, stateHash, authorization, exchange, installationRepositories, repositoryClient, request };
