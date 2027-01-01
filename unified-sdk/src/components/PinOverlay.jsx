import { useLayoutEffect, useRef, useState } from "react";
import { componentFor } from "../lib/pins.mjs";

function available(node) {
  return node && node !== document.documentElement && node !== document.body &&
    !node.closest("[data-unified-feedback-host]") && node.getClientRects().length &&
    getComputedStyle(node).visibility === "visible" && node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0;
}

function navigate(node, key, child) {
  if (node && key === "ArrowUp") return available(node.parentElement) ? node.parentElement : node;
  if (node && key === "ArrowDown") return (child?.parentElement === node && available(child) && child) || Array.from(node.children).find(available) || node;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, {
    acceptNode: el => available(el) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
  });
  if (node?.isConnected) walker.currentNode = node;
  return (key === "ArrowLeft" ? walker.previousNode() : walker.nextNode()) || node;
}

const events = ["pointerover", "pointerout", "mouseover", "mouseout", "pointerdown", "pointerup", "pointercancel", "pointermove", "mousedown", "mouseup", "mousemove", "click", "dblclick", "auxclick", "contextmenu", "submit", "keydown"];

function usePicking(pins, tools) {
  const [target, setTarget] = useState(null);
  const touched = useRef(null), child = useRef(null);
  const { busy, draft, pick, cancel, fail } = pins;
  useLayoutEffect(() => {
    if (!busy) { setTarget(null); touched.current = null; child.current = null; return; }
    const panel = tools.current;
    const point = event => document.elementsFromPoint(event.clientX, event.clientY).find(available);
    function handle(event) {
      const inside = event.composedPath().includes(panel);
      if (event.type === "keydown") {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
          cancel();
        } else if (event.key === "Tab") {
          const fields = [...panel.querySelectorAll("textarea,button:enabled,summary")];
          const current = fields.indexOf(event.composedPath()[0]);
          event.preventDefault();
          fields[(current + (event.shiftKey ? -1 : 1) + fields.length) % fields.length]?.focus();
        } else if (!draft && (event.key.startsWith("Arrow") || (event.key === "Enter" && event.composedPath()[0] === panel))) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (event.key === "Enter") {
            const node = target || navigate(null, "ArrowRight");
            if (node) pick(node);
          } else {
            const node = navigate(target, event.key, child.current);
            if (event.key === "ArrowUp") child.current = target;
            node?.scrollIntoView({ block: "nearest", inline: "nearest" });
            setTarget(node);
            panel.focus({ preventScroll: true });
          }
        }
        return;
      }
      if (inside) return;
      event.stopImmediatePropagation();
      if (event.cancelable) event.preventDefault();
      if (draft) return;
      if (event.type === "pointerdown") touched.current = event.pointerType === "touch" ? touched.current || true : null;
      if (event.type === "pointermove" && event.pointerType !== "touch") setTarget(point(event));
      if (event.type === "click") {
        const node = point(event);
        if (!node) return;
        if (touched.current && touched.current !== node) {
          touched.current = node;
          setTarget(node);
        } else pick(node);
      }
    }
    const listen = event => { try { handle(event); } catch { fail(); } };
    for (const name of events) window.addEventListener(name, listen, true);
    return () => { for (const name of events) window.removeEventListener(name, listen, true); };
  }, [busy, draft, target, tools, cancel, pick, fail]);
  useLayoutEffect(() => {
    if (busy) (tools.current.querySelector("textarea") || tools.current).focus({ preventScroll: true });
  }, [busy, draft, tools]);
  return draft?.node || target;
}

function measure(node) {
  if (!node?.isConnected) return null;
  const box = node.getBoundingClientRect();
  return box.width && box.height ? box : null;
}

function usePositions(entries, target, tools, editing) {
  const [positions, setPositions] = useState({ markers: [] });
  useLayoutEffect(() => {
    let frame;
    const view = window.visualViewport;
    function update() {
      const box = measure(target);
      const counts = new Map();
      const markers = entries.map(({ node }) => {
        const rect = measure(node);
        if (!rect) return null;
        const offset = counts.get(node) || 0;
        counts.set(node, offset + 28);
        const left = Math.min(innerWidth - 28, rect.right - 14);
        const direction = left > innerWidth / 2 ? -1 : 1;
        return { left: left + direction * offset, top: rect.top - 8 };
      });
      const width = view?.width ?? innerWidth, height = view?.height ?? innerHeight;
      const x = view?.offsetLeft || 0, y = view?.offsetTop || 0;
      const clamp = (n, start, end) => Math.max(start + 12, Math.min(n, end - 12));
      let position;
      if (editing) {
        const panel = tools.current;
        const w = panel.offsetWidth, h = panel.offsetHeight;
        const left = box?.left ?? x + (width - w) / 2;
        let top = box ? box.bottom + 14 : y + (height - h) / 2;
        if (box && top + h > height + y - 12 && box.top - h > y + 26) top = box.top - h - 14;
        position = { left: clamp(left, x, x + width - w), top: clamp(top, y, y + height - h), maxHeight: height - 24 };
      }
      setPositions({ box, markers, position });
    }
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    const observer = new ResizeObserver(schedule);
    for (const node of [target, tools.current, ...entries.map(entry => entry.node)]) if (node) observer.observe(node);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    view?.addEventListener("resize", schedule);
    view?.addEventListener("scroll", schedule);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      view?.removeEventListener("resize", schedule);
      view?.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, [entries, target, tools, editing]);
  return positions;
}

function Comment({ pins }) {
  const { pin, index } = pins.draft;
  const [note, setNote] = useState(pin.note || "");
  const { rect, viewport } = pin;
  return <>
    <div className="uf-pin-title"><span className="uf-pin-number">{index + 1}</span>{pin.component || pin.element}</div>
    <textarea className="uf-input" aria-label="Pin comment" placeholder="What should change here?" value={note} maxLength={500} onChange={event => setNote(event.target.value)} />
    <details><summary>What gets sent</summary>
      <div>{pin.element} · {pin.selector}</div>
      {pin.text && <div>“{pin.text}”</div>}
      <div>{pin.page}</div>
      <div>{rect.width} × {rect.height} at ({rect.x}, {rect.y}) in {viewport.width} × {viewport.height}</div>
    </details>
    <div className="uf-details-row">
      <button type="button" className="uf-button uf-button-plain" onClick={pins.cancel}>Cancel</button>
      <button type="button" className="uf-button uf-button-primary" disabled={!note.trim()} onClick={() => pins.save(note)}>{pin.note ? "Save changes" : "Add pin"}</button>
    </div>
  </>;
}

export default function PinOverlay({ pins }) {
  const tools = useRef(null);
  const target = usePicking(pins, tools);
  const { box, markers, position } = usePositions(pins.entries, target, tools, !!pins.draft);
  return <div className="uf-pin-layer" data-picking={pins.busy || undefined}>
    {box && target && <div className="uf-pin-outline" style={{ left: box.left, top: box.top, width: box.width, height: box.height }}>
      {!pins.draft && <span role="status" style={{ top: box.top >= 32 ? -28 : box.height + 4, left: Math.max(0, Math.min(innerWidth - 172, box.left)) - box.left }}>{componentFor(target).split(" > ").pop() || target.localName}</span>}
    </div>}
    {markers.map((style, i) => style && <span className="uf-pin-number" aria-hidden="true" key={i} style={style}>{i + 1}</span>)}
    {pins.busy && <div ref={tools} role="dialog" aria-label={pins.draft ? "Comment on this element" : "Choose an element"} tabIndex={-1}
      className={`uf-pin-tools ${pins.draft ? "uf-pin-comment" : "uf-pin-bar"}`} style={position}>
      {pins.draft ? <Comment pins={pins} /> : <>
        <p>{matchMedia("(hover: none)").matches ? "Tap a part, then tap it again" : "Click the part you mean"}<span>Or use the arrow keys, then Enter</span></p>
        <button type="button" className="uf-button uf-button-plain" onClick={pins.cancel}>Cancel</button>
        <button type="button" className="uf-button uf-button-primary" disabled={!target} onClick={() => pins.pick(target)}>Pick this</button>
      </>}
    </div>}
  </div>;
}
