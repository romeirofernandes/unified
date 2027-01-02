const test = require("node:test");
const assert = require("node:assert/strict");
const { rank } = require("../services/pr-ranking");
const { sourceIndex, rankByContent, find, resolvePath, mentioned, plainPath, classRules, closest } = require("../services/pr-search");
const { fitRequest } = require("../services/pr-prompt");
const source = {
  "src/index.css": ":root { --hatch: red; }\n.hatch { background: repeating-linear-gradient(135deg, var(--hatch) 0 1px); }",
  "src/Hero.jsx": 'import "./index.css";\nexport default function Hero() { return <div className="hatch" />; }',
  "src/use-slant.js": "// The slanted lines behind each illustration.\nexport const slant = 45;",
  "src/Other.jsx": "export default function Other() { return null; }",
  "src/keys.js": `const key = "ghp_${"a".repeat(30)}"; // slanted lines illustration`,
};
const tree = Object.keys(source).map((path, index) => ({ path, type: "blob", mode: "100644", size: source[path].length, sha: String(index).repeat(40) }));
const texts = async shas => new Map(shas.map(sha => [sha, source[tree.find(file => file.sha === sha).path]]));
test("files rank by what is inside them, and files holding credentials stay out", async () => {
  const run = { issue: { title: "Wrong angle" }, acceptance: "Match the slanted line in our illustrations." };
  const candidates = rank(tree, run);
  const index = await sourceIndex(candidates, texts);
  assert.ok(index.partial && !index.entries.some(file => file.path === "src/keys.js"));
  await rankByContent(candidates, index, run);
  assert.equal(candidates[0].path, "src/use-slant.js");
  assert.match(candidates[0].match, /slanted lines/);
  const capped = await sourceIndex(tree.map(file => ({ ...file, size: 300 * 1024 })), () => assert.fail("too large to read"));
  assert.equal(capped.entries.length, 0);
});
test("searching a name puts its definition first and accepts only plain names", async () => {
  const index = await sourceIndex(tree, texts);
  for (const name of ["hatch", ".hatch", "--hatch"]) assert.equal(find(index, name)[0].path, "src/index.css");
  assert.equal(find(index, "hatch")[0].defines, true);
  assert.equal(find(index, "hatch")[1].path, "src/Hero.jsx");
  assert.deepEqual([find(index, "Hero")[0].path, find(index, "Hero")[0].line], ["src/Hero.jsx", 2]);
  for (const name of ["", "(a+)+$", "hat", "x".repeat(80)]) assert.deepEqual(find(index, name), []);
});
test("shortened paths resolve only when they can mean one allowed file", () => {
  const context = { tree: [...tree, { path: "lib/Hero.jsx", type: "blob", mode: "100644", sha: "", size: 1 }, { path: "backend/auth.js", type: "blob", mode: "100644", sha: "", size: 1 }, { path: "src/link.css", type: "blob", mode: "120000", sha: "", size: 1 }] };
  assert.equal(resolvePath(context, "index.css").path, "src/index.css");
  assert.equal(resolvePath(context, "./src/Hero.jsx").path, "src/Hero.jsx");
  for (const path of ["Hero.jsx", "backend/auth.js", "auth.js", "src/link.css", "src", "../src/index.css"]) assert.ok(!resolvePath(context, path), path);
  assert.deepEqual(mentioned("No 'hatch' class, 'src/index.css' was not provided"), { paths: ["src/index.css"], names: ["hatch"] });
});
test("short files stay whole when a long one has to be cut", () => {
  const small = { path: "src/small.js", content: "export const angle = 45;\n".repeat(200) }, long = { path: "src/long.css", content: ".row { color: red; }\n".repeat(5000) };
  const options = { maxTokens: 1800, messages: [{ content: "system" }, { content: JSON.stringify({ issue: { title: "Fix angle" }, files: [small, long] }) }] };
  fitRequest(options, "qwen/qwen3.8-27b");
  const [first, second] = JSON.parse(options.messages[1].content).files;
  assert.equal(first.content, small.content);
  assert.ok(second.excerpts.length);
});
test("paths written with a description or without an extension still resolve", () => {
  const context = { tree };
  assert.equal(plainPath("src/Hero.jsx: move the title"), "src/Hero.jsx");
  for (const path of ["@/src/Hero", "src/Hero", "`src/Hero.jsx`", "src/Hero.jsx: move the title"]) assert.equal(resolvePath(context, path)?.path, "src/Hero.jsx", path);
});
test("the CSS behind a class name comes with the files that use it", async () => {
  const index = await sourceIndex(tree, texts);
  assert.match(JSON.stringify(classRules(index, [{ path: "src/Hero.jsx", content: source["src/Hero.jsx"] }])), /135deg/);
  assert.ok(!/135deg/.test(JSON.stringify(classRules(index, [{ path: "src/Other.jsx", content: source["src/Other.jsx"] }])) || ""));
  const near = await closest(index, { files: [], tree, candidates: tree.map(file => ({ ...file, score: 0 })) }, "What angle do the slanted lines in the illustration use?");
  assert.ok(near.includes("src/use-slant.js"));
});
