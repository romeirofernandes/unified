import { useEffect, useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, PlusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { coverBetween, coverColor, moveCover, resizeCover } from "../lib/covers.mjs";

const percent = value => `${value * 100}%`;
const box = cover => ({ left: percent(cover.x), top: percent(cover.y), width: percent(cover.width), height: percent(cover.height), background: coverColor });
const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export default function ScreenshotEditor({ picture, covers: saved, saving, error, onCancel, onDone }) {
  const dialog = useRef(null), canvas = useRef(null), stage = useRef(null), title = useRef(null), start = useRef(null), nextId = useRef(0), add = useRef(null);
  const [covers, setCovers] = useState(() => saved.map(cover => ({ ...cover, id: nextId.current++ })));
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState("");
  const id = useId();
  const { width, height } = picture.canvas;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    title.current.focus();
    return () => element.close();
  }, []);
  useEffect(() => {
    canvas.current.width = width;
    canvas.current.height = height;
    canvas.current.getContext("2d").drawImage(picture.canvas, 0, 0);
  }, [picture, width, height]);

  function point(event) {
    const bounds = stage.current.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height };
  }
  function addCover(cover) {
    const key = nextId.current++;
    setCovers(list => [...list, { ...cover, id: key }]);
    setNotice("Cover added");
    return key;
  }
  function focusCover(key) {
    requestAnimationFrame(() => (stage.current?.querySelector(`[data-cover="${key}"]`) ?? add.current)?.focus());
  }
  function removeCover(key) {
    const index = covers.findIndex(cover => cover.id === key);
    const neighbour = covers[index + 1] ?? covers[index - 1];
    setCovers(list => list.filter(cover => cover.id !== key));
    setNotice("Cover removed");
    focusCover(neighbour?.id);
  }
  function coverKey(event, cover) {
    if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); removeCover(cover.id); return; }
    const arrow = arrows[event.key];
    if (!arrow) return;
    event.preventDefault();
    const change = event.shiftKey ? resizeCover : moveCover;
    setCovers(list => list.map(item => item.id === cover.id ? change(item, arrow[0] * 0.02, arrow[1] * 0.02) : item));
  }
  function finishDrag(event) {
    if (!start.current) return;
    const bounds = stage.current.getBoundingClientRect();
    const cover = coverBetween(start.current, point(event));
    start.current = null;
    setDraft(null);
    // A plain tap is not a cover.
    if (cover.width * bounds.width >= 6 && cover.height * bounds.height >= 6) addCover(cover);
  }
  return <dialog ref={dialog} className="uf-editor" aria-labelledby={`${id}-title`} aria-describedby={`${id}-hint`} aria-busy={saving || undefined}
    onCancel={event => { event.preventDefault(); if (!saving) onCancel(); }}
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (!saving) onCancel(); } }}>
    <div className="uf-editor-heading">
      <h2 id={`${id}-title`} tabIndex={-1} ref={title}>Check your screenshot</h2>
      <button type="button" className="uf-icon-button" disabled={saving} onClick={onCancel} aria-label="Close without saving"><HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" /></button>
    </div>
    <p id={`${id}-hint`}>{picture.source === "page" ? "Form fields and private areas are already covered. Drag over anything else you want to hide." : "Nothing is covered yet. Drag over anything you want to hide."}</p>
    <div className="uf-stage-frame">
      <div ref={stage} className="uf-stage" style={{ "--uf-ratio": width / height, aspectRatio: `${width} / ${height}` }}
        onPointerDown={event => {
          if (saving || event.button !== 0 || !event.isPrimary) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = point(event);
        }}
        onPointerMove={event => { if (start.current) setDraft(coverBetween(start.current, point(event))); }}
        onPointerUp={finishDrag}
        onPointerCancel={() => { start.current = null; setDraft(null); }}>
        <canvas ref={canvas} role="img" aria-label="Screenshot preview" />
        {covers.map((cover, index) => <div key={cover.id} className="uf-cover" style={box(cover)}>
          <button type="button" data-cover={cover.id} disabled={saving} aria-label={`Remove cover ${index + 1}`} aria-describedby={`${id}-keys`} title="Remove cover"
            onPointerDown={event => event.stopPropagation()} onClick={() => removeCover(cover.id)} onKeyDown={event => coverKey(event, cover)}><HugeiconsIcon icon={Cancel01Icon} size={13} strokeWidth={2} aria-hidden="true" /></button>
        </div>)}
        {draft && <div className="uf-cover" data-draft="" style={box(draft)} />}
      </div>
    </div>
    <p id={`${id}-keys`} hidden>Arrow keys move this cover. Shift and arrow keys resize it. Delete removes it.</p>
    <p role="status" className="uf-sr-only">{notice}</p>
    {error && <p role="alert" className="uf-error">{error}</p>}
    <footer className="uf-editor-footer">
      <button ref={add} type="button" className="uf-button uf-button-secondary" disabled={saving} onClick={() => focusCover(addCover({ x: 0.35, y: 0.4, width: 0.3, height: 0.2 }))}><HugeiconsIcon icon={PlusSignIcon} size={16} aria-hidden="true" />Add cover</button>
      <button type="button" className="uf-button uf-button-plain" disabled={saving || !covers.length} onClick={() => { setCovers([]); setNotice("Covers cleared"); focusCover(); }}>Clear covers</button>
      <button type="button" className="uf-button uf-button-primary" disabled={saving} onClick={() => onDone(covers.map(({ x, y, width: w, height: h }) => ({ x, y, width: w, height: h })))}>
        {saving ? <><span className="uf-spinner" aria-hidden="true" />Saving</> : <><HugeiconsIcon icon={Tick02Icon} size={16} aria-hidden="true" />Use screenshot</>}
      </button>
    </footer>
  </dialog>;
}
