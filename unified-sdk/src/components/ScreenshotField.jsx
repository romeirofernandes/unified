import { useEffect, useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Camera01Icon, Cancel01Icon, ImageAdd01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import ScreenshotEditor from "./ScreenshotEditor";

const fileSize = bytes => bytes < 1000 ? `${bytes} bytes` : bytes < 999_500 ? `${Math.round(bytes / 1000)} KB` : "1 MB";

// A canvas also works on sites whose security policy blocks data and blob images.
function Thumbnail({ image }) {
  const canvas = useRef(null);
  useEffect(() => {
    const target = canvas.current;
    target.height = 320;
    target.width = Math.round(320 * image.width / image.height);
    const paint = target.getContext("2d");
    paint.imageSmoothingQuality = "high";
    paint.drawImage(image, 0, 0, target.width, target.height);
  }, [image]);
  return <canvas ref={canvas} className="uf-thumbnail" role="img" aria-label="Your screenshot" />;
}

export default function ScreenshotField({ screenshot, disabled }) {
  const { status, result, error, canCapture } = screenshot;
  const file = useRef(null), field = useRef(null), returnFocus = useRef(false);
  const working = status === "working" && !screenshot.picture;
  useEffect(() => {
    if (screenshot.busy) { returnFocus.current = true; return; }
    if (!returnFocus.current) return;
    returnFocus.current = false;
    field.current?.querySelector("[data-screenshot-focus]")?.focus({ preventScroll: true });
  }, [screenshot.busy]);
  const pick = () => file.current.click();
  return <div className="uf-extra" ref={field}>
    <input ref={file} type="file" hidden tabIndex={-1} aria-hidden="true" accept="image/png,image/jpeg,image/webp" disabled={disabled}
      onChange={event => { const [chosen] = event.target.files; event.target.value = ""; if (chosen) screenshot.choose(chosen); }} />
    {result ? <div className="uf-attachment">
      <Thumbnail image={result.preview} />
      <p><span>Screenshot added</span><span>{fileSize(result.bytes)}</span></p>
      <button type="button" className="uf-icon-button" data-screenshot-focus="" disabled={disabled} onClick={screenshot.edit} aria-label="Check or cover the screenshot"><HugeiconsIcon icon={PencilEdit02Icon} size={17} aria-hidden="true" /></button>
      <button type="button" className="uf-icon-button" disabled={disabled} onClick={() => { returnFocus.current = true; screenshot.remove(); requestAnimationFrame(() => field.current?.querySelector("[data-screenshot-focus]")?.focus({ preventScroll: true })); }} aria-label="Remove the screenshot"><HugeiconsIcon icon={Cancel01Icon} size={17} aria-hidden="true" /></button>
    </div> : <button type="button" className="uf-button uf-button-secondary uf-button-wide" data-screenshot-focus="" disabled={disabled || working} onClick={canCapture ? screenshot.take : pick}>
      {working ? <><span className="uf-spinner" aria-hidden="true" />{canCapture ? "Waiting for your browser" : "Opening the picture"}</> : <><HugeiconsIcon icon={canCapture ? Camera01Icon : ImageAdd01Icon} size={17} aria-hidden="true" />Add a screenshot</>}
    </button>}
    {error && !screenshot.busy && <p role="alert" className="uf-error">{error}</p>}
    {error && canCapture && !result && <button type="button" className="uf-text-button uf-pick" disabled={disabled || working} onClick={pick}>Choose a picture instead</button>}
    {screenshot.picture && screenshot.busy && <ScreenshotEditor picture={screenshot.picture} covers={screenshot.covers} saving={status === "working"} error={error} onCancel={screenshot.cancel} onDone={screenshot.attach} />}
  </div>;
}
