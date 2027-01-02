// Adapted from Beautiful UI (MIT): https://www.beautifului.dev
import { useEffect, useState } from "react";
import { spent } from "@/lib/run-story";

// A chevron that sweeps to the right across nine cells.
const delays = [90, 180, 270, 0, 90, 180, 90, 180, 270];

export function PixelLoader({ className = "" }) {
  return <span aria-hidden="true" className={`grid shrink-0 grid-cols-[repeat(3,4px)] gap-[1.5px] text-fluid-accent ${className}`}>
    {delays.map((delay, index) => <span key={index} className="pixel size-1 rounded-[1px] bg-current" style={{ animationDelay: `${delay}ms` }} />)}
  </span>;
}

/** Counts up from `since`. Hidden from screen readers, which would read out every second. */
export function Elapsed({ since }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [since]);
  return <span aria-hidden="true" className="min-w-8 text-xs tabular-nums text-muted-foreground">{spent(now - new Date(since).getTime())}</span>;
}
