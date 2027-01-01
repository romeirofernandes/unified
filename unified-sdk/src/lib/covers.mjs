export const coverColor = "#26262a";

// Covers are kept as fractions of the picture, so they fit it at any size.
export function coverBetween(from, to) {
  const clamp = value => Math.min(1, Math.max(0, value));
  const x = clamp(Math.min(from.x, to.x)), y = clamp(Math.min(from.y, to.y));
  return { x, y, width: clamp(Math.max(from.x, to.x)) - x, height: clamp(Math.max(from.y, to.y)) - y };
}

export function moveCover(cover, x, y) {
  return { ...cover, x: Math.min(1 - cover.width, Math.max(0, cover.x + x)), y: Math.min(1 - cover.height, Math.max(0, cover.y + y)) };
}

export function resizeCover(cover, width, height, least = 0.02) {
  return { ...cover, width: Math.min(1 - cover.x, Math.max(least, cover.width + width)), height: Math.min(1 - cover.y, Math.max(least, cover.height + height)) };
}
