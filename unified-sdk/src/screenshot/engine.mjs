import { encodeWithin, fitSize, isMarker, maxEdge, pickMarkers, sameAreas, toPixels } from "./geometry.mjs";
import { findPrivateAreas } from "./private-areas.mjs";

const markerSize = 8;
const edge = markerSize + 2;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const failure = code => Object.assign(new Error(code), { code });

function canvasOf(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function makeMarkers() {
  const layer = document.createElement("div");
  const styles = { all: "initial", position: "fixed", inset: "0", width: "auto", height: "auto", margin: "0", border: "0", padding: "0", background: "transparent", overflow: "visible", "pointer-events": "none", "z-index": "2147483647" };
  for (const [key, value] of Object.entries(styles)) layer.style.setProperty(key, value, "important");
  layer.setAttribute("aria-hidden", "true");
  const shadow = layer.attachShadow({ mode: "closed" });
  const dots = Array.from({ length: 4 }, () => shadow.appendChild(document.createElement("div")));
  document.body.append(layer);
  // The top layer keeps the markers above any dialog the page has open.
  if (layer.showPopover) { layer.popover = "manual"; layer.showPopover(); }
  return {
    show(colors, width, height) {
      dots.forEach((dot, index) => {
        dot.style.cssText = `position:fixed;forced-color-adjust:none;width:${markerSize}px;height:${markerSize}px;left:${index % 2 ? width - markerSize : 0}px;top:${index > 1 ? height - markerSize : 0}px;background:rgb(${colors[index].join(",")})`;
      });
    },
    remove: () => layer.remove(),
  };
}

// Four random corner colours show that a frame is this page, drawn after the widget was hidden,
// and that page positions line up with picture positions. Without that proof there is no picture.
async function takeFrame(video, privateSelector, coverColor, signal) {
  const markers = makeMarkers();
  const read = () => ({ width: innerWidth, height: innerHeight, right: document.documentElement.clientWidth, bottom: window.visualViewport?.scale === 1 ? innerHeight : NaN, areas: findPrivateAreas(privateSelector) });
  const unchanged = (a, b) => a.width === b.width && a.height === b.height && a.right === b.right && sameAreas(a.areas, b.areas);
  let moved = false;
  try {
    const deadline = performance.now() + 5000;
    while (performance.now() < deadline) {
      if (Number.isNaN(read().bottom)) throw failure("zoomed");
      const colors = pickMarkers();
      const before = read();
      markers.show(colors, before.right, before.height);
      const attemptEnds = performance.now() + 900;
      let steady = true;
      while (steady && performance.now() < attemptEnds) {
        await wait(40);
        if (signal.aborted) throw failure("cancelled");
        if (video.readyState < 2 || !video.videoWidth) continue;
        const scaleX = video.videoWidth / before.width, scaleY = video.videoHeight / before.height;
        const canvas = canvasOf(video.videoWidth, video.videoHeight);
        const paint = canvas.getContext("2d", { willReadFrequently: true });
        paint.drawImage(video, 0, 0);
        const found = Math.abs(scaleX / scaleY - 1) < 0.01 && colors.every((color, index) => {
          const x = (index % 2 ? before.right - markerSize / 2 : markerSize / 2) * scaleX;
          const y = (index > 1 ? before.height - markerSize / 2 : markerSize / 2) * scaleY;
          return isMarker(paint.getImageData(Math.floor(x), Math.floor(y), 1, 1).data, color);
        });
        steady = unchanged(before, read());
        if (!steady) moved = true;
        if (!found || !steady) continue;
        // The frame may hold a change this page has not reported yet, so look once more.
        await wait(60);
        steady = unchanged(before, read());
        if (!steady) { moved = true; continue; }
        paint.fillStyle = coverColor;
        for (const area of before.areas) {
          const box = toPixels(area, scaleX, scaleY, 3);
          paint.fillRect(box.x, box.y, box.width, box.height);
        }
        // Trim the thin edge that held the markers.
        const width = Math.floor((before.right - edge * 2) * scaleX), height = Math.floor((before.height - edge * 2) * scaleY);
        const size = fitSize(width, height);
        const picture = canvasOf(size.width, size.height);
        picture.getContext("2d").drawImage(canvas, Math.ceil(edge * scaleX), Math.ceil(edge * scaleY), width, height, 0, 0, size.width, size.height);
        return picture;
      }
    }
    throw failure(moved ? "moving" : "wrong-tab");
  } finally { markers.remove(); }
}

export async function capturePage({ privateSelector, coverColor, signal }) {
  let stream;
  const video = document.createElement("video");
  const hosts = [...document.querySelectorAll("[data-unified-feedback-host]")];
  try {
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser", cursor: "never" }, audio: false,
        preferCurrentTab: true, selfBrowserSurface: "include", surfaceSwitching: "exclude", monitorTypeSurfaces: "exclude",
      });
    } catch (error) { throw failure(error.name === "NotAllowedError" ? "cancelled" : "failed"); }
    if (signal.aborted) throw failure("cancelled");
    const [track] = stream.getVideoTracks();
    if (track.getSettings().displaySurface !== "browser") throw failure("wrong-tab");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await Promise.race([video.play(), wait(3000)]);
    for (const host of hosts) host.style.setProperty("visibility", "hidden", "important");
    return await takeFrame(video, privateSelector, coverColor, signal);
  } catch (error) {
    throw error.code && typeof error.code === "string" ? error : failure("failed");
  } finally {
    stream?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    for (const host of hosts) host.style.removeProperty("visibility");
  }
}

export async function readPicture(file) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw failure("type");
  if (file.size > 25_000_000) throw failure("too-big");
  let bitmap;
  // Drawing it again also drops hidden data such as where a photo was taken.
  try { bitmap = await createImageBitmap(file); } catch { throw failure("unreadable"); }
  const size = fitSize(bitmap.width, bitmap.height, maxEdge);
  const picture = canvasOf(size.width, size.height);
  const paint = picture.getContext("2d");
  paint.fillStyle = "#fff";
  paint.fillRect(0, 0, size.width, size.height);
  paint.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return picture;
}

// Returns what will be sent, plus the same bytes decoded again so the preview is the real thing.
export async function finishPicture(picture, covers, coverColor) {
  const covered = canvasOf(picture.width, picture.height);
  const paint = covered.getContext("2d");
  paint.drawImage(picture, 0, 0);
  paint.fillStyle = coverColor;
  for (const cover of covers) {
    const box = toPixels(cover, picture.width, picture.height);
    paint.fillRect(box.x, box.y, box.width, box.height);
  }
  const blob = await encodeWithin(async (width, height, quality) => {
    const canvas = canvasOf(width, height);
    canvas.getContext("2d").drawImage(covered, 0, 0, width, height);
    const encode = type => new Promise(resolve => canvas.toBlob(resolve, type, quality));
    const webp = await encode("image/webp");
    // Safari answers a webp request with a png.
    return webp?.type === "image/webp" ? webp : encode("image/jpeg");
  }, picture);
  if (!blob) throw failure("too-big");
  const preview = await createImageBitmap(blob);
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(failure("failed"));
    reader.readAsDataURL(blob);
  });
  return { dataUrl, bytes: blob.size, preview };
}
