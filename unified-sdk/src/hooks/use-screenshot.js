import { useCallback, useEffect, useRef, useState } from "react";
import { coverColor } from "../lib/covers.mjs";

const messages = {
  "wrong-tab": "That was not this tab, so the picture was thrown away. Try again and pick this tab.",
  moving: "The page kept moving, so private fields could not be covered and the picture was thrown away.",
  zoomed: "Zoom the page back out, then try again.",
  type: "Choose a PNG, JPEG or WebP picture.",
  "too-big": "That picture is too large. Choose a smaller one.",
  unreadable: "That picture could not be opened. Choose another one.",
  failed: "The screenshot could not be taken. Choose a picture instead.",
};

// Only these browsers can prove which tab was shared. Everyone else picks a picture.
function canCapture() {
  return Boolean(navigator.mediaDevices?.getDisplayMedia) && "CropTarget" in window && window.top === window.self;
}

export function useScreenshot(enabled, privateSelector) {
  const [capture] = useState(() => typeof window !== "undefined" && canCapture());
  const [status, setStatus] = useState("idle");
  const [picture, setPicture] = useState(null);
  const [covers, setCovers] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(async (work, after = "idle") => {
    if (controller.current) return;
    const current = new AbortController();
    controller.current = current;
    setStatus("working");
    setError("");
    try {
      const engine = await import("../screenshot/engine.mjs");
      await work(engine, current.signal);
    } catch (problem) {
      if (current.signal.aborted) return;
      setStatus(after);
      setError(problem.code === "cancelled" ? "" : messages[problem.code] || messages.failed);
    } finally {
      if (controller.current === current) controller.current = null;
    }
  }, []);
  const open = (next, source, signal) => {
    if (signal.aborted) return;
    setPicture({ canvas: next, source });
    setCovers([]);
    setResult(null);
    setStatus("editing");
  };
  return {
    enabled, canCapture: capture, status, picture, covers, setCovers, result, error,
    busy: status === "working" || status === "editing",
    take: () => run(async (engine, signal) => open(await engine.capturePage({ privateSelector, coverColor, signal }), "page", signal)),
    choose: file => run(async (engine, signal) => open(await engine.readPicture(file), "file", signal)),
    edit: () => { setError(""); setStatus("editing"); },
    attach: next => run(async (engine, signal) => {
      const finished = await engine.finishPicture(picture.canvas, next, coverColor);
      if (signal.aborted) return;
      setCovers(next);
      setResult(finished);
      setStatus("ready");
      // If this fails the editor stays open, so an older picture with fewer covers is never sent by mistake.
    }, "editing"),
    cancel: () => {
      setError("");
      if (!result) setPicture(null);
      setStatus(result ? "ready" : "idle");
    },
    remove: () => { setPicture(null); setCovers([]); setResult(null); setError(""); setStatus("idle"); },
  };
}
