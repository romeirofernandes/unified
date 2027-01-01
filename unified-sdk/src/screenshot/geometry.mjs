export const maxBytes = 1_000_000;
export const maxEdge = 1920;

export function fitSize(width, height, edge = maxEdge) {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// Always rounds outwards: a cover may be a pixel too big, never too small.
export function toPixels(area, scaleX, scaleY = scaleX, pad = 0) {
  const x = Math.floor((area.x - pad) * scaleX), y = Math.floor((area.y - pad) * scaleY);
  return { x, y, width: Math.ceil((area.x + area.width + pad) * scaleX) - x, height: Math.ceil((area.y + area.height + pad) * scaleY) - y };
}

export function sameAreas(a, b) {
  return a.length === b.length && a.every((area, index) => ["x", "y", "width", "height"].every(key => Math.abs(area[key] - b[index][key]) < 0.5));
}

export const markerColors = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0], [255, 0, 255], [0, 255, 255]];
export function pickMarkers(random = Math.random) {
  return Array.from({ length: 4 }, () => markerColors[Math.floor(random() * markerColors.length)]);
}
// Screens and video shift colours a little. Half the range still tells all six apart.
export function isMarker(pixel, color) {
  return color.every((value, index) => Math.abs(pixel[index] - value) < 110);
}

// Smaller quality first, then a smaller picture, until it fits.
export async function encodeWithin(encode, size, limit = maxBytes) {
  for (let scale = 1; scale > 0.2; scale *= 0.75) {
    const width = Math.max(1, Math.round(size.width * scale)), height = Math.max(1, Math.round(size.height * scale));
    for (const quality of [0.88, 0.76, 0.6]) {
      const blob = await encode(width, height, quality);
      if (blob && blob.size <= limit) return blob;
    }
  }
  return null;
}
