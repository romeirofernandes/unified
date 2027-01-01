// Everything here can show something a person typed or chose. Frames are covered whole
// because their contents cannot be checked from this page.
export const controls = [
  "input:not([type=hidden])", "textarea", "select", "output",
  "[contenteditable]:not([contenteditable=false])",
  ...["textbox", "searchbox", "combobox", "spinbutton", "slider", "listbox", "checkbox", "radio", "switch"].map(role => `[role=${role}]`),
  "[aria-haspopup=listbox]",
  "iframe", "frame", "object", "embed", "portal", "fencedframe",
  "[data-unified-private]",
].join(",");

// Throws when the page cannot be read for certain. The caller then drops the picture.
export function findPrivateAreas(privateSelector, view = window) {
  const page = view.document;
  if (page.designMode === "on") throw new Error("The whole page is editable.");
  const selector = privateSelector ? `${controls},${privateSelector}` : controls;
  if (privateSelector) page.createDocumentFragment().querySelector(privateSelector);
  const areas = [];
  const add = box => {
    if (box.width > 0 && box.height > 0 && box.right > 0 && box.bottom > 0 && box.left < view.innerWidth && box.top < view.innerHeight) {
      areas.push({ x: box.left, y: box.top, width: box.width, height: box.height });
    }
  };
  const range = page.createRange();
  function visit(node, covered) {
    if (node.nodeType === 3) {
      // Text can spill out of its element, so measure it too.
      if (covered && node.data.trim() && view.getComputedStyle(node.parentElement ?? node.getRootNode().host).visibility === "visible") {
        range.selectNodeContents(node);
        for (const box of range.getClientRects()) add(box);
      }
      return;
    }
    if (node.nodeType !== 1) return;
    // A custom element without an open root may hide a form in a closed one.
    const sealed = node.localName.includes("-") && !node.shadowRoot;
    const hidden = covered || sealed || node.matches(selector);
    if (hidden && view.getComputedStyle(node).visibility === "visible") add(node.getBoundingClientRect());
    if (node.shadowRoot) for (const child of node.shadowRoot.childNodes) visit(child, hidden);
    if (hidden && node.localName === "slot") for (const child of node.assignedNodes({ flatten: true })) visit(child, true);
    for (const child of node.childNodes) visit(child, hidden);
  }
  visit(page.documentElement, false);
  return areas;
}
