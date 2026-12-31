// Check names also appear in saved events. Scrub before clipping so a cut token
// or a multiline private key cannot expose a prefix to the model or the UI.
function scrub(value, limit = 160) {
  if (typeof value !== "string") return "";
  return value.slice(0, 16000)
    .replace(/\x1b\[[0-9;]*m/g, "")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/gi, "[redacted]")
    .replace(/[a-z][a-z0-9+.\-]{0,63}:\/\/[^\s/]+@/gi, "[redacted]@")
    .replace(/\b(?:bearer|basic)\s+[^\s]+|(?:gh[pousr]_|github_pat_|\bsk-|gsk_|xox[baprs]-|AKIA|ASIA|AIza|npm_|eyJ)[\w.\-]+/gi, "[redacted]")
    .replace(/\b[\w.-]{0,100}(?:token|password|passwd|secret|api[_ -]?key|access[_ -]?key|authorization|cookie)["']?\s*[:=]\s*[^\r\n]*/gi, "[redacted]")
    .replace(/[\x00-\x09\x0b-\x1f]/g, " ").trim().slice(0, limit);
}

function failures(run, checks, statuses) {
  return [
    ...checks.filter(item => item.status === "completed" && item.conclusion === "failure" && (!item.head_sha || item.head_sha === run.headSha)),
    ...statuses.filter(item => ["failure", "error"].includes(item.state)).map(item => ({ statusId: item.id, name: item.context, output: { summary: item.description } })),
  ].filter(item => !run.requiredCheck || item.name === run.requiredCheck).slice(0, 3);
}

function sameFailures(expected, current) {
  const keys = items => items.map(item => JSON.stringify([
    Object.hasOwn(item, "statusId") ? "status" : "check", item.statusId ?? item.id, item.name,
  ])).sort();
  return JSON.stringify(keys(expected)) === JSON.stringify(keys(current));
}

async function checkPages(api, path, key) {
  const items = [];
  let total;
  const seen = new Set();
  for (let page = 1; page <= 3; page++) {
    const data = await api(page === 1 ? path : `${path}&page=${page}`).catch(() => null);
    const batch = data?.[key];
    if (!Array.isArray(batch) || batch.length > 100) return null;
    if (page === 1) total = data.total_count;
    if (total !== data.total_count) return null;
    for (const item of batch) {
      if (item.id != null && seen.has(item.id)) return null;
      seen.add(item.id);
      items.push(item);
    }
    if (total != null && items.length >= total) return items.length === total ? items : null;
    if (batch.length < 100) return total == null ? items : null;
  }
  return null;
}

async function evidence(api, failed) {
  const reports = [];
  for (const check of failed) {
    const output = check.output || {};
    const details = [scrub(output.title), scrub(output.summary, 400), scrub(output.text, 400)];
    if (Number.isSafeInteger(check.id) && output.annotations_count !== 0) {
      const annotations = await api(`/check-runs/${check.id}/annotations?per_page=5`, { allow404: true }).catch(() => null);
      for (const item of (annotations || []).slice(0, 5)) {
        const message = [scrub(item.title), scrub(item.message, 300)].filter(Boolean).join(" ");
        if (message) details.push(`${scrub(item.path)}:${Number.isInteger(item.start_line) ? item.start_line : "?"} ${message}`);
      }
    }
    const text = details.filter(Boolean).join("\n");
    if (text.replace(/\[redacted\]/g, "").trim()) reports.push(`${scrub(check.name)}\n${text}`);
  }
  return reports.join("\n\n").slice(0, 2400);
}
module.exports = { scrub, failures, evidence, sameFailures, checkPages };
