const { posix } = require("node:path");
const { builtinModules } = require("node:module");
const { parse } = require("@babel/parser");
const traverse = require("@babel/traverse").default;
const { getBindingIdentifiers } = require("@babel/types");
const globals = require("globals");
const { safePath } = require("./pr-policy");
const { repositoryTree } = require("./pr-ranking");
const { sourceIndex } = require("./pr-search");

const code = /\.(jsx?|tsx?)$/;
const known = new Set([...Object.keys(globals.browser), ...Object.keys(globals.builtin), "process", "require", "module", "exports", "global", "__dirname", "__filename", "undefined", "arguments", "JSX", "NodeJS", "React"]);
const values = new Set(["TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression", "TSTypeAssertion", "TSEnumMember", "TSExportAssignment"]);
const line = (content, number) => content.split("\n")[number - 1]?.trim().slice(0, 160) || "";

function read(path, content) {
  return parse(content, { sourceType: "module", allowReturnOutsideFunction: true, plugins: [...(path.endsWith(".ts") ? [] : ["jsx"]), ...(/\.tsx?$/.test(path) ? ["typescript", "decorators"] : [])] });
}
function facts(path, content) {
  const ast = read(path, content);
  const imports = [], exported = new Set();
  let star = false, scope;
  const missing = new Map();
  traverse(ast, {
    Program(program) { scope = program.scope; },
    ReferencedIdentifier(item) {
      const { name } = item.node;
      // Types vanish before the code runs, and the parser does not track where each one is declared.
      if (missing.has(name) || (item.parent.type === "ExportSpecifier" && /\.tsx?$/.test(path)) || item.scope.hasBinding(name, true) || (item.parent.type.startsWith("TS") && !values.has(item.parent.type))) return;
      missing.set(name, item.node.loc?.start.line);
    },
  });
  for (const node of ast.program.body) {
    if (node.type === "ImportDeclaration") imports.push({ source: node.source.value, line: node.loc.start.line, names: node.specifiers.map(item => item.type === "ImportSpecifier" ? item.imported.name || item.imported.value : item.type === "ImportDefaultSpecifier" ? "default" : "*") });
    if (node.type === "ExportAllDeclaration") { if (node.exported) exported.add(node.exported.name); else star = true; }
    if (node.type === "ExportDefaultDeclaration" || node.type === "TSExportAssignment") exported.add("default");
    if (node.type === "ExportNamedDeclaration") {
      if (node.source) imports.push({ source: node.source.value, line: node.loc.start.line, names: node.specifiers.map(item => item.local?.name || "*") });
      for (const item of node.specifiers) exported.add(item.exported.name || item.exported.value);
      const { declaration } = node;
      if (declaration?.id) exported.add(declaration.id.name);
      for (const item of declaration?.declarations || []) for (const name of Object.keys(getBindingIdentifiers(item))) exported.add(name);
    }
  }
  const unused = Object.values(scope.bindings).filter(binding => binding.kind === "module" && !binding.referenced).map(binding => binding.identifier.name);
  return { imports, exported, star, unused, missing };
}
/** Braces, strings and comments, which is where a CSS edit goes wrong. */
function cssProblem(content) {
  let depth = 0;
  for (let at = 0, number = 1; at < content.length; at++) {
    const char = content[at];
    if (char === "\n") number++;
    else if (char === "\\") at++;
    else if (char === "/" && content[at + 1] === "*") {
      const end = content.indexOf("*/", at + 2);
      if (end < 0) return `a comment that starts on line ${number} never ends`;
      number += content.slice(at, end).split("\n").length - 1; at = end + 1;
    } else if (char === '"' || char === "'") {
      let end = at + 1;
      while (end < content.length && content[end] !== char && content[end] !== "\n") end += content[end] === "\\" ? 2 : 1;
      if (content[end] !== char) return `a quote on line ${number} is never closed`;
      at = end;
    } else if (char === "{") depth++;
    else if (char === "}" && --depth < 0) return `there is an extra closing brace on line ${number}`;
  }
  return depth ? `${depth} brace${depth === 1 ? " is" : "s are"} never closed` : "";
}

const endings = ["", ".js", ".jsx", ".ts", ".tsx", ".css", ".json", ".mdx", ".d.ts", "/index.js", "/index.jsx", "/index.ts", "/index.tsx"];
function target(source, from, spec) {
  const bare = spec.replace(/[?#].*$/, "");
  const swap = bare.replace(/\.(js|jsx)$/, "");
  const variants = [...endings.map(end => bare + end), ...(swap === bare ? [] : [".ts", ".tsx"].map(end => swap + end))];
  if (bare.startsWith(".")) return variants.map(item => posix.join(posix.dirname(from), item)).find(path => source.paths.has(path));
  if (!bare.includes("/")) return undefined;
  const rest = variants.map(item => item.replace(/^[^/]*\//, ""));
  return rest.map(item => [...source.paths].find(path => path.endsWith("/" + item))).find(Boolean);
}
const packageName = spec => spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/");

/** Problems a compiler would find in the changed files. Anything that cannot be checked is left alone. */
async function check(files, updated, source) {
  const problems = [];
  const originals = new Map(files.map(file => [file.path, file.content || ""]));
  const changed = new Map(updated.map(file => [file.path, file.content]));
  for (const { path, content } of updated) {
    const original = originals.get(path) || "";
    if (path.endsWith(".css")) {
      const problem = cssProblem(content);
      if (problem && !cssProblem(original)) problems.push(`${path}: ${problem}.`);
      continue;
    }
    if (!code.test(path) || content.length > 300000) continue;
    let before, after;
    // A file this parser cannot read to begin with says nothing about the change.
    try { before = facts(path, original); } catch { continue; }
    try { after = facts(path, content); }
    catch (error) {
      const at = error.loc?.line;
      problems.push(`${path} no longer parses${at ? ` at line ${at}` : ""}: ${String(error.message).replace(/\s*\(\d+:\d+\)$/, "").slice(0, 160)}${at ? ` Near: ${line(content, at)}` : ""}`);
      continue;
    }
    for (const [name, at] of after.missing) if (!before.missing.has(name) && !known.has(name)) problems.push(`${path} uses ${name}${at ? ` on line ${at}` : ""} but never defines or imports it.`);
    for (const name of after.unused) if (!before.unused.includes(name) && name !== "React") problems.push(`${path} imports ${name} but does not use it. Remove the import or use it.`);
    const had = new Set(before.imports.flatMap(item => [item.source, ...item.names.map(name => `${item.source} ${name}`)]));
    for (const item of after.imports) {
      const fresh = item.names.filter(name => !had.has(`${item.source} ${name}`));
      if (had.has(item.source) && !fresh.length) continue;
      if (/^(node:|virtual:|https?:|#)/.test(item.source) || builtinModules.includes(item.source)) continue;
      const installed = source.packages?.has(packageName(item.source));
      const found = installed || !source.paths ? null : target(source, path, item.source);
      if (installed) continue;
      if (!had.has(item.source) && source.paths && !found && (item.source.startsWith(".") || source.packages)) {
        problems.push(item.source.startsWith(".") || /^[@~]\//.test(item.source) ? `${path} imports ${item.source}, which does not exist.` : `${path} imports ${item.source}, which this project does not have installed.`);
        continue;
      }
      if (!found || !code.test(found)) continue;
      const text = changed.get(found) ?? await source.read(found);
      let other;
      try { other = typeof text === "string" && facts(found, text); } catch { continue; }
      if (!other || other.star || !other.exported.size) continue;
      const absent = fresh.filter(name => name !== "*" && !other.exported.has(name));
      if (absent.length) problems.push(`${path} imports ${absent.join(", ")} from ${item.source}, but it only exports ${[...other.exported].slice(0, 12).join(", ")}.`);
    }
    const gone = original ? [...before.exported].filter(name => !after.exported.has(name)) : [];
    const index = gone.length ? await source.index?.() : null;
    const stem = posix.parse(path).name === "index" ? posix.basename(posix.dirname(path)) : posix.parse(path).name;
    for (const name of gone) {
      const user = index?.entries.find(entry => entry.path !== path && !changed.has(entry.path) && entry.lines.some(text => text.includes(`/${stem}`) && /\b(from|import|require)\b/.test(text) && (name === "default" ? /import\s+\w/.test(text) : new RegExp(`\\b${name.replace(/\$/g, "\\$")}\\b`).test(text))));
      if (user) problems.push(`${path} no longer exports ${name}, which ${user.path} still imports.`);
    }
  }
  return problems.slice(0, 6);
}

/** What the base commit holds, read at most once per job and only when something asks. */
function repository(run, { api, texts, sourceFile }) {
  const once = make => { let value; return () => value ??= make().catch(() => null); };
  const tree = once(() => repositoryTree(api, run.baseTree));
  const index = once(async () => texts ? sourceIndex((await tree() || []).filter(file => file.type === "blob" && file.mode === "100644" && safePath(file.path)), texts) : null);
  const manifests = new Map();
  async function packages(paths) {
    const names = new Map();
    for (const file of await tree() || []) {
      if (file.type !== "blob" || posix.basename(file.path) !== "package.json" || file.size > 100000) continue;
      const folder = posix.dirname(file.path);
      if (folder !== "." && !paths.some(path => path.startsWith(folder + "/"))) continue;
      if (!manifests.has(file.path)) manifests.set(file.path, await api(`/git/blobs/${file.sha}`).then(blob => JSON.parse(Buffer.from(blob.content, "base64").toString("utf8"))).catch(() => null));
      const value = manifests.get(file.path);
      if (!value) return null;
      for (const key of ["dependencies", "peerDependencies", "devDependencies"]) for (const [name, version] of Object.entries(value[key] || {}))
        if (/^(@[\w.-]+\/)?[\w.-]{1,100}$/.test(name)) names.set(name, { version: String(version).slice(0, 20), dev: key === "devDependencies" });
      if (typeof value.name === "string") names.set(value.name, { version: "", dev: true });
    }
    return names.size ? names : null;
  }
  async function source(path) {
    const file = safePath(path) && (await tree())?.find(item => item.path === path && item.type === "blob" && item.mode === "100644");
    return file ? sourceFile(file).then(value => value.content, () => null) : null;
  }
  return { tree, index, packages, read: source };
}
/** The libraries the changed code can use, so a fix reaches for what is already there. */
function libraries(packages) {
  return packages ? [...packages].filter(([, item]) => !item.dev).map(([name, { version }]) => `${name}@${version}`).slice(0, 60) : undefined;
}
async function verify(run, files, updated) {
  const tree = await run.source?.tree();
  const made = (run.files || []).filter(file => file.newFile).map(file => file.path);
  return check(files, updated, {
    paths: tree && new Set([...tree.map(file => file.path), ...made]),
    packages: await run.source?.packages(updated.map(file => file.path)),
    read: path => run.source?.current?.find(file => file.path === path)?.content ?? run.source?.read(path),
    index: () => run.source?.index(),
  });
}
module.exports = { check, verify, repository, libraries, cssProblem };
