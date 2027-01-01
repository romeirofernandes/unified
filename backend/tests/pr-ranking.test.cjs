const test = require("node:test");
const assert = require("node:assert/strict");
const { repositoryTree, rank, neighbors, hints } = require("../services/pr-ranking");
const { excerpt } = require("../services/pr-prompt");
const { applyPatch } = require("../services/pr-policy");
const run = { issue: { title: "Fix the banner" }, pins: [{ component: "PricingCard > Button", text: "See offers", selector: ".offer" }] };
const blob = path => ({ path, type: "blob", mode: "100644", size: 500 });
test("truncated trees walk immutable subtrees and stop at the request cap", async () => {
  const sha = "a".repeat(40);
  const child = "b".repeat(40);
  const api = async path => path.includes(child) ? { tree: [blob("Button.jsx")] }
    : path.endsWith("=1") ? { truncated: true } : { tree: [{ type: "tree", path: "src", sha: child }] };
  assert.equal((await repositoryTree(api, sha))[1].path, "src/Button.jsx");
  let calls = 0;
  await assert.rejects(repositoryTree(async path => { calls++; return api(path.replace(child, sha)); }, sha), /40 requests/);
  assert.equal(calls, 40);
});
test("pin components and relative imports outrank 20,000 files and unsafe paths", () => {
  const files = Array.from({ length: 20000 }, (_, i) => blob(`app/banner-${i}.tsx`));
  files.push(blob("src/PricingCard.jsx"), blob("lib/Card.css"), blob("src/evil\nButton.jsx"), blob("src/../Button.jsx"), blob("src/<Button>.jsx"));
  const ranked = rank(files, run);
  assert.equal(ranked.length, 20002);
  assert.equal(ranked[0].path, "src/PricingCard.jsx");
  neighbors(ranked, [{ path: ranked[0].path, content: 'import "../lib/Card.css"' }]);
  assert.equal(ranked[1].path, "lib/Card.css");
});
test("excerpts retain real ranges but matches must be unique across the entire file", () => {
  const file = { path: "src/Card.jsx", content: 'import "./a.css"\nSave\n' + "// filler\n".repeat(9000) + "function PricingCard() {\nSave\n}" };
  const result = excerpt(file, hints(run), 300);
  assert.equal(result.excerpts[0].startLine, 1);
  assert.equal(result.excerpts.at(-1).endLine, 9005);
  assert.match(result.excerpts.at(-1).content, /PricingCard/);
  assert.throws(() => applyPatch([file], [{ path: file.path, before: "Save", after: "Confirm" }]), /exactly one/);
});
