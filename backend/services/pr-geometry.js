// Models often get the direction of a drawn line backwards, so it is worked out here and sent as a fact.
const unitOf = value => /^-?0(?:\.0+)?[a-z%]*$/i.test(value) ? "" : value.match(/^-?(?:\d+\.?\d*|\.\d+)(%|[a-z]+)$/i)?.[1] ?? null;
const lean = (dx, dy) => dx * dy < 0 ? "/" : "\\";

function polygonFact(source) {
  const points = source.replace(/^(?:evenodd|nonzero)\s*,/, "").split(",").map(point => point.trim().split(/\s+/));
  if (points.length < 3 || points.some(point => point.length !== 2 || point.some(value => unitOf(value) === null))) return null;
  const edges = [];
  for (const [index, from] of points.entries()) {
    const to = points[(index + 1) % points.length];
    const dx = parseFloat(to[0]) - parseFloat(from[0]), dy = parseFloat(to[1]) - parseFloat(from[1]);
    const across = new Set([from[0], to[0]].map(unitOf).filter(Boolean)), down = new Set([from[1], to[1]].map(unitOf).filter(Boolean));
    if (!dx || !dy || across.size !== 1 || down.size !== 1) continue;
    const [x] = across, [y] = down;
    const angle = x === y && x !== "%"
      ? `at a fixed ${Math.round(Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI)} degrees from horizontal`
      : x === "%" || y === "%" ? "at an angle that changes with the shape of the element, because x percentages use its width and y percentages its height" : "at an angle that depends on the units";
    edges.push(`the edge from (${from.join(" ")}) to (${to.join(" ")}) leans ${lean(dx, dy)} ${angle}`);
  }
  return edges.length ? `In polygon(${source}), ${edges.join(" and ")}.` : null;
}
function gradientFact(degrees) {
  const angle = ((Number(degrees) % 180) + 180) % 180;
  if (!(angle % 90)) return `Lines drawn by a ${degrees}deg linear gradient are ${angle ? "vertical" : "horizontal"}.`;
  const tilt = Math.round(angle < 90 ? angle : 180 - angle);
  return `Lines drawn by a ${degrees}deg linear gradient lean ${angle > 90 ? "/" : "\\"} at a fixed ${tilt} degrees from horizontal, whatever the size of the element.`;
}

// Facts about the slanted shapes in some source, or undefined when there are none.
function geometry(...texts) {
  const text = texts.filter(Boolean).join("\n");
  const shapes = [...new Set([...text.matchAll(/polygon\(([^()]{1,300})\)/g)].map(match => match[1].trim().replace(/\s+/g, " ")))].slice(0, 8).map(polygonFact).filter(Boolean);
  if (!shapes.length) return undefined;
  const gradients = [...new Set([...text.matchAll(/linear-gradient\(\s*(-?\d+(?:\.\d+)?)deg/g)].map(match => match[1]))].slice(0, 4).map(gradientFact);
  return [...shapes, ...gradients, "An edge keeps a fixed angle only when both axes use the same absolute or viewport unit, such as vmax. Every frame of an animated polygon needs the same number of points, and its last frame must still cover the whole element when it reveals one."];
}
module.exports = { geometry };
