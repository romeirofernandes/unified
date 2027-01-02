const { posix } = require("node:path");
const { fail, safePath, limits } = require("./pr-policy");

async function repositoryTree(api, sha) {
  const queue = [{ sha, prefix: "" }];
  const entries = [];
  let calls = 0;
  async function read(hash, recursive) {
    if (++calls > 40 || !/^[a-f0-9]{40}$/.test(hash)) throw fail("The repository tree could not be checked in 40 requests. Connect a smaller repository.");
    return api(`/git/trees/${hash}${recursive ? "?recursive=1" : ""}`);
  }
  for (const item of queue) {
    let result = await read(item.sha, true).catch(error => {
      if (error.code === "tree_limit") return { truncated: true };
      throw error;
    });
    const walk = result.truncated;
    if (walk) result = await read(item.sha, false);
    if (result.truncated || !Array.isArray(result.tree)) throw fail("GitHub returned an incomplete directory. Check the repository and reassess.");
    for (const file of result.tree) {
      const path = item.prefix + file.path;
      if (entries.length >= 120000 || path.length > 4096) throw fail("The repository tree is too large. Connect a smaller repository.");
      entries.push({ ...file, path });
      if (walk && file.type === "tree" && path.length < 240) queue.push({ sha: file.sha, prefix: path + "/" });
    }
  }
  return entries;
}

function words(text) {
  const tokens = text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return new Set([...(tokens.match(/[a-z0-9]{2,}/g) || []), ...(text.toLowerCase().match(/[a-z0-9]{3,}/g) || [])]);
}
const compact = text => text.replace(/[-_]/g, "");
const stem = path => posix.parse(path).name.toLowerCase();
function hints(run) {
  const pins = run.pins || [];
  const components = pins.flatMap(pin => pin.component.split(">").map(part => part.trim().toLowerCase())).filter(Boolean);
  const terms = words([run.issue.title, run.issue.description, run.acceptance, ...pins.flatMap(pin => [pin.component, pin.selector, pin.text])].join(" "));
  return { components, terms, title: words(run.issue.title) };
}
function rank(tree, run, hits = []) {
  const { components, terms, title } = hints(run);
  const pinned = new Set(components.map(compact));
  const candidates = [];
  const found = new Set(hits);
  for (const file of tree) {
    if (file.type !== "blob" || file.mode !== "100644" || !safePath(file.path) || file.size > limits.fileBytes) continue;
    const name = stem(file.path);
    let score = pinned.has(compact(name)) ? 1000 : title.has(name) ? 80 : terms.has(name) ? 40 : 0;
    if (found.has(file.path)) score += 30;
    for (const word of words(file.path)) if (terms.has(word)) score += title.has(word) ? 6 : 2;
    candidates.push({ ...file, score });
    if (candidates.length > limits.treeFiles) throw fail("More than 25,000 source files were found. Connect a smaller repository.");
  }
  if (!candidates.length) throw fail("No supported source files were found. Choose a repository with React, CSS or documentation files.");
  return candidates.sort(byScore);
}
const byScore = (a, b) => b.score - a.score || a.path.localeCompare(b.path);
function neighbors(candidates, sources) {
  const imports = new Set();
  const folders = new Set();
  for (const { path, content } of sources) {
    const folder = posix.dirname(path);
    folders.add(folder);
    for (const [, name] of content.matchAll(/(?:from|import|require\()\s*["'](\.[^"'\n]{1,240})["']/g))
      imports.add(posix.join(folder, name));
  }
  for (const file of candidates) {
    const bare = file.path.replace(/\.[^.]+$/, "");
    if ([file.path, bare, bare.replace(/\/index$/, "")].some(path => imports.has(path))) file.score += 35;
    if (folders.has(posix.dirname(file.path))) file.score += 12;
  }
  return candidates.sort(byScore);
}
module.exports = { repositoryTree, rank, neighbors, hints, stem, words };
