// A straight edge that leans the same way as the `.hatch` lines.
export function frames({ dark }) {
  return {
    clip: [
      'polygon(0 0, 0 0, 0 0)',
      'polygon(0 0, 200vmax 0, 0 200vmax)'
    ],
    reverse: !dark,
    // Uses the curve the hero draws its selection box with.
    duration: 1000,
    easing: 'cubic-bezier(0.65, 0, 0.35, 1)'
  }
}
