const test = require("node:test");
const assert = require("node:assert/strict");
const { digestHtml, slackDigest } = require("../services/digest-format");
const input = { project: { _id: "project", name: 'App <script>alert("name")</script>' }, count: 4, summary: { tldr: '<img src=x onerror="bad"> & overview', features: ["Fix **export**", "Improve setup <unsafe>"] } };
test("HTML digests escape feedback, preserve actions and link to responses and preferences", () => {
  const html = digestHtml(input);
  assert.doesNotMatch(html, /<script>|<img src=x|<unsafe>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /4 new responses/);
  assert.match(html, /Fix export/);
  assert.match(html, /Improve setup &lt;unsafe&gt;/);
  assert.match(html, /project\/project\/feedbacks/);
  assert.match(html, /integrations\?project=project/);
  assert.match(html, /background:#f5f5f5/);
  assert.match(html, /max-width:600px/);
});
test("Slack digests keep feedback as plain rich text, number every item and link to the inbox", () => {
  const { blocks, text } = slackDigest(input);
  assert.deepEqual([blocks[0].type, blocks[0].text.type], ["header", "plain_text"]);
  assert.match(blocks[0].text.text, /^4 new responses on App/);
  assert.doesNotMatch(text, /<script>/);
  assert.equal(blocks[1].elements[0].elements[0].text, input.summary.tldr);
  const list = blocks[2].elements[1];
  assert.equal(list.style, "ordered");
  assert.deepEqual(list.elements.map((item) => item.elements[0].text), ["Fix export", "Improve setup <unsafe>"]);
  assert.deepEqual(blocks.at(-2).elements.map((button) => button.text.text), ["Open inbox", "View responses"]);
  assert.match(blocks.at(-2).elements[0].url, /inbox\?project=project/);
  // Only our own settings link may be parsed by Slack.
  assert.equal(blocks.filter((block) => JSON.stringify(block).includes("mrkdwn")).length, 1);
});
test("long Slack digests keep every item and stay under the block limit", () => {
  const { blocks } = slackDigest({ ...input, count: 1, summary: { tldr: "Overview", features: Array.from({ length: 45 }, (_, index) => `Item ${index}`) } });
  const lists = blocks.flatMap((block) => block.type === "rich_text" ? block.elements : []).filter((element) => element.type === "rich_text_list");
  assert.deepEqual(lists.map((list) => list.offset), [0, 10, 20, 30, 40]);
  assert.equal(lists.flatMap((list) => list.elements).length, 45);
  assert.match(blocks[0].text.text, /^1 new response on/);
  assert.ok(blocks.length < 50);
});
test("recaps and samples say what they are", () => {
  assert.match(slackDigest({ ...input, recap: true }).blocks[0].text.text, /^Your week on/);
  assert.match(slackDigest({ ...input, test: true }).blocks[0].text.text, /^Sample digest for/);
});
