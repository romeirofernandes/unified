const { words, hints } = require("./pr-ranking");
const { fail } = require("./pr-policy");
const { contextBytes } = require("./groq-client");
const { modelText } = require("./pr-evidence");
const schemas = require("./pr-ai-schemas");

function excerpt(file, query, limit) {
  if (!file.content || file.content.length <= limit) return file;
  const lines = file.content.split("\n");
  const ranked = [];
  const imports = [];
  for (const [index, line] of lines.entries()) {
    if (/^\s*import\b/.test(line) && imports.length < 6) imports.push(index);
    if (line.length > limit) continue;
    let score = 0;
    for (const word of words(line)) {
      if (query.terms.has(word)) score++;
      if (query.title.has(word)) score += 3;
      if (query.components.includes(word)) score += 12;
    }
    if (score && /\b(function|class|const|export)\b/.test(line)) score += 5;
    if (score) ranked.push({ index, score });
  }
  const selected = new Set();
  function add(index) {
    if (lines[index] == null || selected.has(index) || lines[index].length + 1 > limit) return;
    limit -= lines[index].length + 1;
    selected.add(index);
  }
  const centers = ranked.sort((a, b) => b.score - a.score).slice(0, 3).map(item => item.index);
  if (!centers.length) centers.push(0);
  add(centers[0]);
  imports.forEach(add);
  for (let distance = 0; distance < 100 && limit > 0; distance++)
    for (const index of centers) { add(index + distance); add(index - distance); }
  const excerpts = [];
  for (const index of [...selected].sort((a, b) => a - b)) {
    const last = excerpts.at(-1);
    if (last && last.endLine === index) { last.endLine++; last.content += "\n" + lines[index]; }
    else excerpts.push({ startLine: index + 1, endLine: index + 1, content: lines[index] });
  }
  return { path: file.path, excerpts };
}

// Short files go in whole, and what they leave over goes to the long ones.
function share(files, total) {
  let left = total, count = files.length;
  for (const size of files.map(file => file.content?.length || 0).sort((a, b) => a - b)) {
    if (size > left / count) break;
    left -= size; count--;
  }
  return count ? Math.floor(left / count) : total;
}
function fitRequest(options, model, pins, scale = 1) {
  const input = JSON.parse(options.messages[1].content);
  input.issue = { title: modelText(input.issue.title, 2000), description: modelText(input.issue.description, 4000) };
  input.acceptance = modelText(input.acceptance, 4000);
  if (pins?.length) input.pins = pins;
  const budget = Math.floor(scale * (contextBytes() ? contextBytes() - options.maxTokens * 3 : model === "qwen/qwen3.8-27b" ? Math.floor(Math.min(6600, 7700 - options.maxTokens) * 3.7) : 22000));
  const fits = () => {
    options.messages[1].content = JSON.stringify(input);
    return Buffer.byteLength(JSON.stringify(options.messages)) <= budget;
  };
  if (fits()) return;
  while (input.otherPaths?.length > 15) { input.otherPaths = input.otherPaths.slice(0, -10); if (fits()) return; }
  if (options.schema === schemas.selection) {
    while (input.files.length > 1) { input.files.pop(); if (fits()) return; }
  } else if (input.files?.length) {
    const files = input.files;
    const query = hints({ ...input, issue: { ...input.issue, title: [input.issue.title, input.step?.title, input.step?.note, input.problem, input.untrustedDiagnostics].join(" ") } });
    input.files = [];
    if (!fits()) throw Object.assign(fail("Split this change into smaller reviews."), { code: "context_limit" });
    const available = budget - Buffer.byteLength(JSON.stringify(options.messages));
    for (let total = available; share(files, total) >= 100; total = Math.floor(total * 0.8)) {
      const size = share(files, total);
      input.files = files.map(file => excerpt(file, query, size));
      if (fits() && input.files.every(file => file.excerpts?.length !== 0)) return;
    }
  }
  throw Object.assign(fail("The source or patch cannot fit a safe review. Split the issue or name a smaller component."), { code: "context_limit" });
}
module.exports = { fitRequest, excerpt };
