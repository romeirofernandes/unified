const key = "unified:visitor";
let fallback = "";

/** A random id that only remembers this browser's own votes. It says nothing about who someone is. */
export function visitorId() {
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^[\w-]{32,64}$/.test(saved)) return saved;
  } catch { /* storage can be blocked, so the id lasts for this visit */ }
  if (!fallback) fallback = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  try { localStorage.setItem(key, fallback); } catch { /* same */ }
  return fallback;
}
