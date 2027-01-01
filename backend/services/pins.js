const { redact } = require("./feedback-item");
const { pageUrl } = require("./report-context");

function field(value, limit) {
  if (typeof value !== "string" || value.length > 8192) return "";
  return redact(value.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim()).slice(0, limit);
}

function box(value, position) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { x, y, width, height } = value;
  const result = position ? { x, y, width, height } : { width, height };
  if (Object.values(result).every(n => Number.isInteger(n) && Math.abs(n) <= 1e7) && width > 0 && height > 0) return result;
}

function cleanPins(value) {
  if (!Array.isArray(value)) return [];
  const pins = [];
  for (const pin of value.slice(0, 10)) {
    const note = field(pin?.note, 500);
    const selector = field(pin?.selector, 301);
    const element = field(pin?.element, 81);
    const page = pageUrl(pin?.page);
    const rect = box(pin?.rect, true);
    const viewport = box(pin?.viewport, false);
    if (!note || !selector || selector.length > 300 || !/^[a-z][\w:-]{0,79}$/i.test(element) || !page || !rect || !viewport) continue;
    pins.push({ note, selector, element, page, rect, viewport, component: field(pin.component, 120), text: field(pin.text, 80) });
  }
  return pins;
}

module.exports = { cleanPins };
