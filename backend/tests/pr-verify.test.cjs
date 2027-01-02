const test = require("node:test");
const assert = require("node:assert/strict");
const { settle } = require("../services/pr-edits");
const { check, repository, libraries } = require("../services/pr-verify");
const { applyPatch } = require("../services/pr-policy");

const card = { path: "src/Card.jsx", content: 'import { useState } from "react";\nimport { Button } from "./Button";\n\nexport function Card() {\n  const [open] = useState(false);\n  return (\n    <div className="card">\n      <Button>It’s {open}</Button>\n      <p>Save</p>\n      <p>Save</p>\n    </div>\n  );\n}\n' };
const applied = edits => applyPatch([card], settle([card], edits))[0].content;
test("edits that differ only in spacing, quotes or a short path land in the one place they mean", () => {
  const result = applied([
    { path: "Card.jsx", before: '<div className="card">\n<Button>It\'s {open}</Button>', after: '<div className="card wide">\n<Button size="lg">It’s {open}</Button>' },
    { path: card.path, before: "same", after: "same" },
  ]);
  assert.match(result, /\n {4}<div className="card wide">\n {4}<Button size="lg">/);
  assert.match(applied([{ path: card.path, before: "const  [open] = useState(false);", after: "const [open] = useState(true);" }]), /\n {2}const \[open\] = useState\(true\);\n/);
});
test("an edit with no place or several comes back with the real text beside it", () => {
  const detail = edit => { try { settle([card], [{ path: card.path, after: "x", ...edit }]); } catch (error) { return error.detail; } };
  assert.match(detail({ before: "<Button>It was {open} before</Button>" }), /around line 8[^]*<Button>It’s \{open\}<\/Button>/);
  assert.match(detail({ before: "<p>Save</p>" }), /at lines 9, 10/);
  const made = { path: "src/New.jsx", newFile: true, content: "" };
  assert.deepEqual(settle([made], [{ path: made.path, before: "", after: "new" }]), [{ path: made.path, before: "", after: "new" }]);
});

const source = {
  paths: new Set(["src/Card.jsx", "src/Button.jsx", "src/lib/cn.ts", "src/index.css"]), packages: new Map([["react", {}]]),
  read: async path => ({ "src/Button.jsx": "export function Button() { return null; }", "src/lib/cn.ts": "export const cn = (...a: string[]) => a.join(' ');\nexport type Names = string;" })[path],
  index: async () => ({ entries: [{ path: "src/Page.jsx", lines: ['import { Card } from "./Card";'] }] }),
};
const problems = (change, file = card) => check([file], [{ path: file.path, content: change(file.content) }], source);
test("sound changes pass", async () => {
  assert.deepEqual(await problems(text => text.replace("<p>Save</p>", "<p>Saved</p>")), []);
  assert.deepEqual(await problems(text => text.replace('"./Button";', '"./Button";\nimport { cn, type Names } from "@/lib/cn";').replace('"card"', '{cn("card", window.name)}').replace(", type Names", "")), []);
  const typed = { path: "src/a.ts", content: "export const a = 1;" };
  assert.deepEqual(await problems(() => "type Box<T> = { value: T };\nexport const a = { value: 1 } as const satisfies Box<number>;", typed), []);
  const css = { path: "src/index.css", content: '.a { color: red; }' };
  assert.deepEqual(await problems(() => '.a { content: "}"; /* { */ }\n@media (width > 1px) { .b { color: red; } }', css), []);
  assert.deepEqual(await problems(text => text + " fine", { path: "src/broken.jsx", content: "const = ;" }), []);
});
test("changes a compiler would refuse are named", async () => {
  const cases = [
    [text => text.replace("</div>", ""), /no longer parses/],
    [text => text.replace("useState(false)", "useMemo(() => 1)"), /uses useMemo on line 5[^]*imports useState but does not use it/],
    [text => text.replace("<p>Save</p>", "<Icon />"), /uses Icon/],
    [text => text.replace("./Button", "./Buton"), /imports \.\/Buton, which does not exist/],
    [text => text.replace("{ Button }", "{ Button, Link }").replace("<p>Save</p>", "<Link />"), /imports Link from \.\/Button, but it only exports Button/],
    [text => 'import moment from "moment";\n' + text.replace("Save", "{moment()}"), /moment, which this project does not have installed/],
    [text => text.replace("export function Card", "export function Panel"), /no longer exports Card, which src\/Page\.jsx still imports/],
  ];
  for (const [change, expected] of cases) assert.match((await problems(change)).join(" "), expected);
  assert.match((await problems(() => ".a { color: red;", { path: "src/index.css", content: ".a {}" }))[0], /never closed/);
});
test("installed packages come from the manifests above a file, and the base commit is read once", async () => {
  const sha = "a".repeat(40); let trees = 0;
  const manifest = { name: "web", dependencies: { react: "^19.0.0" }, devDependencies: { vite: "^6" } };
  const api = async path => path.includes("/git/trees/") ? (trees++, { tree: ["package.json", "web/package.json", "other/package.json"].map((name, at) => ({ path: name, type: "blob", mode: "100644", size: 9, sha: String(at).repeat(40) })) })
    : { content: Buffer.from(JSON.stringify(path.endsWith("1".repeat(40)) ? manifest : path.endsWith("0".repeat(40)) ? {} : { dependencies: { wrong: "1" } })).toString("base64") };
  const base = repository({ baseTree: sha }, { api });
  const packages = await base.packages(["web/src/a.jsx"]);
  assert.deepEqual([...packages.keys()], ["react", "vite", "web"]);
  assert.deepEqual(libraries(packages), ["react@^19.0.0"]);
  await base.packages(["web/src/a.jsx"]); assert.equal(trees, 1);
  assert.equal(await base.read("web/.env"), null);
});
