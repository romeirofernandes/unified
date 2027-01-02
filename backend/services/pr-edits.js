const { fail } = require("./pr-policy");

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const quotes = text => text.replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, '["“”]');
const lineAt = (content, index) => content.slice(0, index).split("\n").length;
function places(content, text) {
  const found = [];
  for (let at = content.indexOf(text); at >= 0 && found.length < 6; at = content.indexOf(text, at + 1)) found.push(at);
  return found;
}
const around = (content, line, reach = 3) => content.split("\n").slice(Math.max(0, line - 1 - reach), line + reach).join("\n").slice(0, 700);

// The same code with other spacing or curly quotes is still the same place.
function loose(content, before) {
  const tokens = before.trim().split(/\s+/);
  if (before.length > 6000 || tokens.join("").length < 6) return [];
  return [...content.matchAll(new RegExp(tokens.map(token => quotes(escape(token))).join("\\s+"), "g"))];
}
const indent = text => text.match(/^[ \t]*(?=\S)/m)?.[0] ?? "";
function reindent(after, from, to) {
  if (from === to || !after.includes("\n")) return after;
  return after.split("\n").map((line, index) => !index ? line : line.startsWith(from) ? to + line.slice(from.length) : line).join("\n");
}
// The closest line in the file, so a correction can copy the real text.
function nearest(content, before) {
  const words = new Set(before.match(/[\w$-]{3,}/g) || []);
  let best = 0, line = 0;
  content.split("\n").forEach((text, index) => {
    const score = new Set((text.match(/[\w$-]{3,}/g) || []).filter(word => words.has(word))).size;
    if (score > best) { best = score; line = index + 1; }
  });
  return line;
}

/**
 * Turns proposed edits into exact ones. A near match with a single possible place is corrected here,
 * and anything else comes back with the real text beside it.
 */
function settle(files, edits) {
  if (!Array.isArray(edits)) return edits;
  const contents = new Map(files.map(file => [file.path, file.content ?? ""]));
  const settled = [];
  for (const edit of edits) {
    if (typeof edit?.path !== "string" || typeof edit.before !== "string" || typeof edit.after !== "string") return edits;
    let { path, before, after } = edit;
    if (!contents.has(path)) {
      const close = [...contents.keys()].filter(name => name.endsWith("/" + path.replace(/^\.?\//, "")));
      if (close.length === 1) path = close[0];
    }
    const content = contents.get(path);
    if (before === after && edits.length > 1) continue;
    if (content === undefined || !before || before === after) { settled.push({ path, before, after }); if (content === "" && !before) contents.set(path, after); continue; }
    let exact = places(content, before);
    if (!exact.length) {
      const matches = loose(content, before);
      if (matches.length === 1) {
        const actual = matches[0][0];
        const start = content.lastIndexOf("\n", matches[0].index) + 1;
        const from = indent(before), trimmed = after.trim() ? after.replace(/^\s*\n/, "").replace(/^[ \t]+/, "").trimEnd() : "";
        after = reindent(trimmed, from, content.slice(start, matches[0].index).match(/^[ \t]*$/) ? content.slice(start, matches[0].index) : from);
        before = actual;
        exact = places(content, before);
      }
    }
    if (!exact.length) {
      const line = nearest(content, before);
      throw Object.assign(fail(`A patch must match exactly one location in the saved file. The text for ${path} was not found.`), {
        detail: `The before text for ${path} is not in the file. Copy it character for character.${line ? ` The closest code, around line ${line}, is:\n${around(content, line)}` : ""}`,
      });
    }
    if (exact.length > 1) throw Object.assign(fail(`A patch must match exactly one location in the saved file. The text for ${path} appears more than once.`), {
      detail: `The before text for ${path} appears at lines ${exact.map(at => lineAt(content, at)).join(", ")}. Add the line above or below the one you mean. Around the first:\n${around(content, lineAt(content, exact[0]))}`,
    });
    if (before === after) continue;
    contents.set(path, content.slice(0, exact[0]) + after + content.slice(exact[0] + before.length));
    settled.push({ path, before, after });
  }
  return settled;
}
module.exports = { settle };
