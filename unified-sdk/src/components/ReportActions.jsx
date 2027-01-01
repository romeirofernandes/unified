import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUpRight01Icon, Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";

export default function ReportActions({ url, onClose }) {
  const [copy, setCopy] = useState("idle");
  const follow = useRef(null), link = useRef(null);
  useEffect(() => { follow.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (copy === "failed") { link.current?.focus(); link.current?.select(); }
    if (copy !== "copied") return;
    const timer = setTimeout(() => setCopy("idle"), 2500);
    return () => clearTimeout(timer);
  }, [copy]);
  async function copyLink() {
    try { await navigator.clipboard.writeText(url); setCopy("copied"); } catch { setCopy("failed"); }
  }
  return <div className="uf-report">
    <a ref={follow} className="uf-button uf-button-primary" href={url} target="_blank" rel="noopener noreferrer">Follow your report<HugeiconsIcon icon={ArrowUpRight01Icon} size={16} aria-hidden="true" /><span className="uf-sr-only">(opens in a new tab)</span></a>
    <div className="uf-report-row">
      <button type="button" className="uf-button uf-button-secondary" onClick={copyLink}><HugeiconsIcon icon={copy === "copied" ? Tick02Icon : Copy01Icon} size={16} aria-hidden="true" />{copy === "copied" ? "Link copied" : "Copy link"}</button>
      <button type="button" className="uf-button uf-button-secondary" onClick={onClose}>Done</button>
    </div>
    <span role="status" className="uf-sr-only">{copy === "copied" ? "Link copied" : ""}</span>
    {copy === "failed" && <div className="uf-report-link">
      <p role="alert">Your browser blocked copying. Copy the link from here.</p>
      <input ref={link} className="uf-input" readOnly value={url} aria-label="Report link" onFocus={event => event.target.select()} />
    </div>}
  </div>;
}
