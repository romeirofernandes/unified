const { safePath, sensitive, limits } = require("./pr-policy");
const { words } = require("./pr-ranking");
const { modelText } = require("./pr-evidence");

const reach = { files: 1500, bytes: 6 * 1024 * 1024, fileBytes: 200 * 1024 };
const common = new Set("a an and are as at be been but by can do does for from has have how i if in into is it its like make more my need needs no not of on or our please should so some than that the their them then there these they this to too up us use want was we were what when which will with would you your fix change update add remove instead also just".split(" "));
// People write "lines" and code says "line".
const root = word => word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
const roots = text => [...words(text)].map(root);
const readable = file => (!file.type || file.type === "blob") && (!file.mode || file.mode === "100644") && safePath(file.path) && !(file.size > limits.fileBytes);

/** Reads the text of every supported file once, so a search covers what is inside them and not only their names. */
async function sourceIndex(files, texts) {
  const batches = [];
  let bytes = 0, count = 0, batch = [], size = 0;
  for (const file of files) {
    if (file.size > reach.fileBytes || !/^[a-f0-9]{40}$/.test(file.sha)) continue;
    if (++count > reach.files || (bytes += file.size) > reach.bytes) break;
    if (batch.length && (batch.length >= 60 || size + file.size > 500 * 1024)) { batches.push(batch); batch = []; size = 0; }
    batch.push(file); size += file.size;
  }
  if (batch.length) batches.push(batch);
  const read = new Map();
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let next = batches.shift(); next; next = batches.shift())
      for (const [sha, text] of await texts(next.map(file => file.sha))) read.set(sha, text);
  }));
  const entries = files.filter(file => typeof read.get(file.sha) === "string" && !sensitive(read.get(file.sha)))
    .map(file => ({ path: file.path, lines: read.get(file.sha).split("\n") }));
  return { entries, partial: entries.length < files.length };
}

const breathe = () => new Promise(resolve => setImmediate(resolve));
/** Scores files by the issue's own words, where a rare word counts for more. Adds the line that matched best. */
async function rankByContent(candidates, index, run) {
  const title = new Set(roots(run.issue.title));
  const terms = new Set(roots([run.issue.title, run.issue.description, run.acceptance, ...(run.pins || []).map(pin => pin.text)].join(" ")).filter(word => word.length > 2 && !common.has(word)));
  if (!terms.size) return;
  const seen = new Map();
  const rows = [];
  for (const { path, lines } of index.entries) {
    // A big repository takes a while, and the same process answers people.
    if (rows.length % 20 === 19) await breathe();
    const counts = new Map();
    const found = lines.map(line => {
      const hits = line.length > 2000 ? [] : [...new Set(roots(line))].filter(word => terms.has(word));
      for (const word of hits) counts.set(word, (counts.get(word) || 0) + 1);
      return hits;
    });
    for (const word of counts.keys()) seen.set(word, (seen.get(word) || 0) + 1);
    rows.push({ path, lines, counts, found });
  }
  const weight = word => Math.log(1 + rows.length / seen.get(word)) * (title.has(word) ? 2 : 1);
  let best = 0;
  for (const row of rows) {
    row.score = 0;
    for (const [word, count] of row.counts) row.score += weight(word) * (1 + Math.log(count));
    row.score /= 1 + Math.log2(1 + row.lines.length / 150);
    best = Math.max(best, row.score);
  }
  const byPath = new Map(rows.map(row => [row.path, row]));
  for (const file of candidates) {
    const row = byPath.get(file.path);
    if (!row?.score) continue;
    file.score += 50 * row.score / best;
    let top = 0;
    row.found.forEach((hits, at) => {
      const value = hits.reduce((sum, word) => sum + weight(word), 0);
      if (value > top) { top = value; file.match = modelText(row.lines[at].trim(), 110); }
    });
  }
  candidates.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Finds a word inside the source. The place that defines it comes before the places that use it. */
function find(index, term) {
  const name = String(term).trim().replace(/^[.#]|^--/, "");
  if (!/^[\w$][\w$ -]{1,59}$/.test(name)) return [];
  const word = new RegExp(`(^|[^\\w$-])(?:--)?${escape(name)}(?![\\w$-])`, "i");
  const defines = new RegExp(`(?:\\b(?:function|class|const|let|var|type|interface|enum|@utility|@keyframes)\\s+|@utility\\s+|@keyframes\\s+)${escape(name)}(?![\\w$-])`);
  const styles = new RegExp(`^[^{]*[.#]${escape(name)}(?![\\w$-])[^{;]*[{,]|^\\s*--${escape(name)}\\s*:`);
  const hits = [];
  for (const { path, lines } of index.entries) {
    const css = path.endsWith(".css");
    const at = lines.findIndex(line => line.length <= 2000 && (defines.test(line) || (css && styles.test(line))));
    const line = at >= 0 ? at : lines.findIndex(text => text.length <= 2000 && word.test(text));
    if (line >= 0) hits.push({ path, line: line + 1, text: modelText(lines[line].trim(), 110), defines: at >= 0 });
  }
  return hits.sort((a, b) => b.defines - a.defines);
}

/** The CSS behind the class names these files use, for the classes this project defines itself. */
function classRules(index, files) {
  const sheets = index.entries.filter(entry => entry.path.endsWith(".css") && !files.some(file => file.path === entry.path));
  const names = new Set(files.filter(file => /\.[jt]sx$/.test(file.path)).flatMap(file => [...(file.content || "").matchAll(/["'`]([^"'`\n]{2,400})["'`]/g)].flatMap(item => item[1].split(/\s+/))).concat(files.flatMap(file => [...(file.content || "").matchAll(/`\.([\w-]+)`/g)].map(item => item[1]))).filter(name => /^[a-z][\w-]{2,40}$/i.test(name)));
  const rules = [];
  for (const { path, lines } of sheets) for (let at = 0; at < lines.length && rules.length < 8; at++) {
    const name = lines[at].match(/^\s*(?:\.|@utility\s+)([\w-]+)\s*\{/)?.[1];
    if (!name || !names.delete(name)) continue;
    let end = at;
    for (let depth = 0; end < Math.min(lines.length, at + 14); end++) { depth += lines[end].split("{").length - lines[end].split("}").length; if (depth <= 0) break; }
    rules.push({ path, line: at + 1, css: lines.slice(at, end + 1).join("\n").slice(0, 500) });
  }
  return rules;
}
/** The unread files that say most about a piece of text. */
async function closest(index, context, text, count = 2) {
  const have = new Set(context.files.map(file => file.path));
  const open = (context.candidates || []).filter(file => !have.has(file.path)).map(file => ({ ...file, score: 0 }));
  await rankByContent(open, index, { issue: { title: text } });
  return open.filter(file => file.score > 0).slice(0, count).map(file => file.path);
}
/** Models like to say what they will do beside the path. Only the path counts. */
const plainPath = path => String(path).trim().replace(/^[`'"]+/, "").match(/^[\w@./-]+\.\w{1,5}(?=$|[\s:`'"(,])/)?.[0] || String(path).trim();
/** Turns a path a model wrote, even a shortened one, into the one real file it can mean. */
function resolvePath(context, path) {
  const wanted = plainPath(path).replace(/^(?:@|~|\.)?\//, "");
  const known = [...(context.candidates || []), ...(context.tree || [])];
  const exact = known.find(file => file.path === wanted);
  if (exact) return readable(exact) ? exact : null;
  // Imports leave the extension out, so the model often does too.
  const bare = !/\.\w+$/.test(wanted);
  if (bare && !wanted.includes("/")) return null;
  const close = new Map(known.filter(file => ("/" + (bare ? file.path.replace(/(?:\/index)?\.\w+$/, "") : file.path)).endsWith("/" + wanted) && readable(file)).map(file => [file.path, file]));
  return close.size === 1 ? [...close.values()][0] : null;
}
/** What a refusal says it could not see: file names, and the names it put in quotes. */
function mentioned(reason) {
  const text = String(reason || "");
  const paths = text.match(/[\w./-]+\.(?:jsx?|tsx?|css|mdx?)\b/g) || [];
  const names = [...text.matchAll(/['"`‘“]([.#]?[\w$-]{3,60})['"`’”]/g)].map(item => item[1]).filter(name => !paths.includes(name));
  return { paths: [...new Set(paths)].slice(0, 6), names: [...new Set(names)].slice(0, 4) };
}
module.exports = { sourceIndex, rankByContent, find, classRules, closest, plainPath, resolvePath, mentioned };
