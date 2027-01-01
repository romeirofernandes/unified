import { controls } from "../screenshot/private-areas.mjs";
import { cleanText, pageAddress } from "./details.mjs";

function stable(value) {
  return /^[a-z][\w-]{0,79}$/i.test(value) &&
    !/^(?:radix|headlessui|react|mui|ember|:r)[-_\d]|\d{4}|[a-f\d]{8}|(?:^|[-_])(?=\w*\d)(?=\w*[a-z])\w{8,}$/i.test(value);
}

export function selectorFor(target) {
  const page = target.ownerDocument;
  let tail = "";
  const unique = selector => {
    const matches = page.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === target;
  };
  for (let node = target; node; node = node.parentElement) {
    const test = node.getAttribute("data-testid");
    const tag = CSS.escape(node.localName);
    const choices = [];
    if (stable(test || "")) choices.push(`[data-testid="${test}"]`);
    if (stable(node.id)) choices.push("#" + node.id);
    choices.push(tag);
    for (const choice of choices) {
      if ((choice + tail).length <= 300 && unique(choice + tail)) return choice + tail;
    }
    const siblings = Array.from(node.parentElement?.children || []).filter(other => other.localName === node.localName);
    const part = siblings.length > 1 ? `${tag}:nth-of-type(${siblings.indexOf(node) + 1})` : tag;
    if ((part + tail).length > 300) break;
    if (part !== tag && unique(part + tail)) return part + tail;
    tail = " > " + part + tail;
  }
  return "";
}

export function componentFor(node) {
  try {
    const names = [];
    const key = Object.keys(node).find(key => key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$"));
    let fiber = key && node[key];
    for (let i = 0; fiber && i < 100 && names.length < 3; i++, fiber = fiber.return) {
      const type = fiber.type;
      if (!type || typeof type === "string") continue;
      const name = type.displayName || type.name || type.render?.displayName || type.render?.name || type.type?.name;
      if (typeof name === "string" && /^[\w.$()-]{3,120}$/.test(name) && name !== names[0]) names.unshift(name);
    }
    return names.join(" > ").slice(-120);
  } catch { return ""; }
}

function publicText(node, privateSelector) {
  try {
    if (node.ownerDocument.designMode === "on") return "";
    const hidden = [controls, "input,button,option,fieldset,datalist,meter,progress,script,style,template", privateSelector].filter(Boolean).join(",");
    if (node.closest(hidden) || node.querySelector(hidden)) return "";
    // A closed shadow tree or a slot can put public-looking text in a private control.
    const unsafe = el => el.localName.includes("-") || el.shadowRoot || el.assignedSlot;
    for (let el = node; el; el = el.parentElement) if (unsafe(el)) return "";
    if (Array.from(node.querySelectorAll("*")).some(unsafe)) return "";
    return cleanText(node.innerText, 80);
  } catch { return ""; }
}

export function capturePin(node, privateSelector) {
  const selector = selectorFor(node);
  const page = pageAddress(window.location.href);
  const { x, y, width, height } = node.getBoundingClientRect();
  if (!selector || !page || !node.isConnected || width <= 0 || height <= 0) throw new Error("Unavailable element");
  return {
    selector, page, component: componentFor(node), element: node.localName, text: publicText(node, privateSelector),
    rect: { x: Math.round(x), y: Math.round(y), width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) },
    viewport: { width: window.innerWidth, height: window.innerHeight },
  };
}
