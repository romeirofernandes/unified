const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const plain = (value) => String(value).replace(/\*\*/g, "");
function digestLinks(project) {
  const base = process.env.FRONTEND_URL || "http://localhost:5173";
  const origin = new URL(base);
  if (!["http:", "https:"].includes(origin.protocol)) throw new Error("Invalid frontend origin.");
  return { responses: new URL(`/project/${encodeURIComponent(project._id)}/feedbacks`, origin).toString(), inbox: new URL(`/dashboard/inbox?project=${encodeURIComponent(project._id)}`, origin).toString(), settings: new URL(`/dashboard/integrations?project=${encodeURIComponent(project._id)}`, origin).toString() };
}
function digestHtml({ project, summary, count, test = false, recap = false }) {
  const links = digestLinks(project);
  const e = escapeHtml;
  const items = summary.features.map((feature, index) => `<tr><td valign="top" width="32" style="padding:12px 0;border-bottom:1px solid #ebebeb;color:#737373;font:12px/24px monospace">${String(index + 1).padStart(2, "0")}</td><td style="padding:12px 0;border-bottom:1px solid #ebebeb;font:14px/24px Arial,sans-serif;color:#262626">${e(plain(feature))}</td></tr>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${recap ? "Weekly recap" : "Feedback digest"}</title></head><body style="margin:0;padding:0;background:#f5f5f5;color:#262626"><div style="display:none;max-height:0;overflow:hidden">${e(`${count} new responses for ${project.name}. ${plain(summary.tldr).slice(0, 120)}`)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f5"><tr><td align="center" style="padding:40px 16px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px">
<tr><td style="padding:0 0 20px"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#d2440c" width="28" height="28" style="border-radius:8px;line-height:0"><div style="width:11px;height:5px;margin:0 0 3px 6px;border-radius:3px;background:#f0b8a0"></div><div style="width:11px;height:5px;margin:0 0 0 11px;border-radius:3px;background:#ffffff"></div></td><td style="padding-left:9px;color:#262626;font:bold 17px/28px Arial,sans-serif;letter-spacing:-0.4px">unified</td></tr></table></td></tr>
<tr><td style="background:#ffffff;border:1px solid #e5e5e5;border-radius:14px;padding:32px 28px">
<p style="margin:0 0 12px;color:#6f6f6f;font:13px/20px Arial,sans-serif">${recap ? test ? "Test weekly recap" : "Weekly recap" : test ? "Test digest" : "Feedback digest"}</p>
<h1 style="margin:0 0 16px;color:#262626;font:bold 24px/1.3 Arial,sans-serif;letter-spacing:-0.5px;overflow-wrap:anywhere">${e(project.name)}</h1>
<p style="margin:0 0 28px"><span style="display:inline-block;background:#fff3ed;border-radius:6px;padding:5px 9px;color:#a83608;font:12px/18px Arial,sans-serif">${count} new response${count === 1 ? "" : "s"}</span></p>
<p style="margin:0 0 10px;color:#6f6f6f;font:13px/20px Arial,sans-serif">Overview</p>
<p style="margin:0 0 28px;font:15px/27px Arial,sans-serif;white-space:pre-line">${e(plain(summary.tldr))}</p>
${items ? `<p style="margin:0 0 4px;color:#6f6f6f;font:13px/20px Arial,sans-serif">${recap ? "Highlights" : "What to address"}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:28px">${items}</table>` : ""}
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#d2440c" style="border-radius:10px"><a href="${e(links.responses)}" style="display:inline-block;padding:12px 18px;color:#fff;text-decoration:none;font:bold 13px/20px Arial,sans-serif">View responses</a></td></tr></table>
</td></tr><tr><td style="padding:20px 2px;color:#6f6f6f;font:12px/21px Arial,sans-serif">${recap ? "Your week in feedback." : test ? "This is a sample. Your scheduled digests use new feedback." : "New feedback, summarized for your team."}<br><a href="${e(links.settings)}" style="color:#6f6f6f;text-decoration:underline">Manage delivery preferences</a></td></tr>
</table></td></tr></table></body></html>`;
}
// Rich text is never parsed by Slack, so feedback can’t add links, mentions or emoji.
const richText = (...elements) => ({ type: "rich_text", elements });
const richLine = (value, style) => ({ type: "rich_text_section", elements: [{ type: "text", text: plain(value).slice(0, 2900) || " ", ...(style ? { style } : {}) }] });
function slackDigest({ project, summary, count, test = false, recap = false }) {
  const links = digestLinks(project);
  const responses = `${count} new response${count === 1 ? "" : "s"}`;
  const heading = `${test ? recap ? "Sample recap for" : "Sample digest for" : recap ? "Your week on" : `${responses} on`} ${project.name}`.slice(0, 150);
  const blocks = [
    { type: "header", text: { type: "plain_text", text: heading, emoji: false } },
    richText(richLine(summary.tldr)),
  ];
  if (recap && !test) blocks.splice(1, 0, { type: "context", elements: [{ type: "plain_text", text: responses, emoji: false }] });
  // Lists are split so a long digest keeps every item.
  const features = summary.features.slice(0, 200);
  for (let offset = 0; offset < features.length; offset += 10) blocks.push(richText(
    ...(offset ? [] : [richLine(recap ? "Highlights" : "What to address", { bold: true })]),
    { type: "rich_text_list", style: "ordered", offset, elements: features.slice(offset, offset + 10).map((feature) => richLine(feature)) },
  ));
  const button = (text, url) => ({ type: "button", text: { type: "plain_text", text }, url });
  blocks.push(
    { type: "actions", elements: [button("Open inbox", links.inbox), button("View responses", links.responses)] },
    { type: "context", elements: [{ type: "mrkdwn", text: `<${links.settings}|Change when these arrive>` }] },
  );
  return { text: heading.replace(/[<>&]/g, (char) => escapeHtml(char)), blocks, unfurl_links: false, unfurl_media: false };
}
module.exports = { digestHtml, slackDigest, digestLinks };
