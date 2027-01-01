import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, CursorPointer01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { pinsToMarkdown } from "../../../shared/pins.mjs";

export default function PinsField({ pins, disabled }) {
  const [message, setMessage] = useState("");
  const opener = useRef(null), add = useRef(null);
  useEffect(() => {
    if (pins.busy || !opener.current) return;
    const target = opener.current.disabled || !opener.current.isConnected ? add.current : opener.current;
    target?.focus({ preventScroll: true });
    opener.current = null;
  }, [pins.busy, pins.entries]);
  function start(event, index) {
    opener.current = event.currentTarget;
    setMessage("");
    pins.start(index);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(pinsToMarkdown(pins.values));
      setMessage("Copied");
    } catch { setMessage("Copying was blocked."); }
  }
  return <div className="uf-extra uf-pins">
    <button type="button" ref={add} className="uf-button uf-button-secondary uf-button-wide" disabled={disabled} aria-disabled={pins.entries.length >= 10}
      onClick={event => { if (pins.entries.length < 10) start(event); }}>
      <HugeiconsIcon icon={CursorPointer01Icon} size={17} aria-hidden="true" />{pins.entries.length >= 10 ? "10 pins added" : "Point at something"}
    </button>
    {pins.error && <p className="uf-error" role="alert">{pins.error}</p>}
    {pins.values.map((pin, i) => <div className="uf-attachment" key={i}>
      <span className="uf-pin-number">{i + 1}</span>
      <p><span>{pin.note}</span><span>{pin.component || pin.element}</span></p>
      <button type="button" className="uf-icon-button" disabled={disabled} aria-label={`Edit pin ${i + 1}`} onClick={event => start(event, i)}><HugeiconsIcon icon={PencilEdit02Icon} size={17} aria-hidden="true" /></button>
      <button type="button" className="uf-icon-button" disabled={disabled} aria-label={`Remove pin ${i + 1}`} onClick={() => { setMessage(""); opener.current = add.current; pins.remove(i); }}><HugeiconsIcon icon={Cancel01Icon} size={17} aria-hidden="true" /></button>
    </div>)}
    {pins.entries.length > 0 && <div className="uf-details-row"><span role="status">{message}</span><button className="uf-text-button" type="button" onClick={copy} disabled={disabled}>Copy</button></div>}
  </div>;
}
