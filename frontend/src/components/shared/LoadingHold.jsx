import { useLayoutEffect, useRef } from "react";

let startedAt = 0;
let endedAt = -Infinity;

// Auth, route and data loaders often follow each other. Treat them as one wait,
// so the 200ms hold runs once and the skeleton never blinks between them.
export default function LoadingHold({ children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const now = performance.now();
    if (now - endedAt > 100) startedAt = now;
    ref.current.style.animationDelay = `${Math.round(200 - (now - startedAt))}ms`;
    return () => { endedAt = performance.now(); };
  }, []);
  return <div ref={ref} className="loading-hold">{children}</div>;
}
