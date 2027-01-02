const test = require("node:test");
const assert = require("node:assert/strict");
const { geometry } = require("../services/pr-geometry");
test("slanted edges and gradient lines are described the way a browser draws them", () => {
  const facts = geometry("clip: 'polygon(0 0, 200% 0, 0 200%)'", "linear-gradient(135deg, red, blue)").join("\n");
  assert.match(facts, /\(200% 0\) to \(0 200%\) leans \/ at an angle that changes with the shape/);
  assert.match(facts, /135deg linear gradient lean \/ at a fixed 45 degrees/);
  assert.match(geometry("polygon(0 0, 200vmax 0, 0 200vmax)")[0], /leans \/ at a fixed 45 degrees/);
  assert.match(geometry("polygon(0 0, 200% 0, 200% 200%)")[0], /leans \\ /);
  assert.match(geometry("polygon(0 0, 9px 0, 0 9px)", "linear-gradient(45deg, red, blue)").join("\n"), /45deg linear gradient lean \\ /);
});
test("square shapes, calculated points and plain source add nothing", () => {
  for (const source of ["", undefined, "const a = 1;", "polygon(0 0, 100% 0, 100% 100%, 0 100%)", "polygon(0 0, var(--x) 0, 0 10px)", "linear-gradient(135deg, red, blue)"]) assert.equal(geometry(source), undefined, source);
});
