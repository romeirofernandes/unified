import { useState } from "react";
import { capturePin } from "../lib/pins.mjs";

export function usePins(enabled, privateSelector) {
  const [entries, setEntries] = useState([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  function cancel() {
    setBusy(false);
    setDraft(null);
  }
  function fail() {
    cancel();
    setError("Could not identify that part of the page. Try another one.");
  }
  return {
    enabled, busy, entries, draft, error, cancel, fail,
    values: entries.map(entry => entry.pin),
    start(index) {
      setError("");
      setDraft(entries[index] ? { ...entries[index], index } : null);
      setBusy(true);
    },
    pick(node) {
      try {
        setDraft({ node, pin: capturePin(node, privateSelector), index: entries.length });
      } catch { fail(); }
    },
    save(note) {
      const next = [...entries];
      next[draft.index] = { node: draft.node, pin: { ...draft.pin, note: note.trim() } };
      setEntries(next);
      cancel();
    },
    remove(index) { setEntries(entries.filter((_, i) => i !== index)); },
  };
}
