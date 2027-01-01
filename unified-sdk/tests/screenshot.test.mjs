import test from "node:test";
import assert from "node:assert/strict";
import { coverBetween, moveCover, resizeCover } from "../src/lib/covers.mjs";
import { encodeWithin, fitSize, isMarker, markerColors, maxBytes, pickMarkers, sameAreas, toPixels } from "../src/screenshot/geometry.mjs";

test("pictures shrink to the longest edge and never grow", () => {
  assert.deepEqual(fitSize(3840, 2160), { width: 1920, height: 1080 });
  assert.deepEqual(fitSize(1170, 2532), { width: 887, height: 1920 });
  assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitSize(10000, 1), { width: 1920, height: 1 });
});

test("a cover can be dragged in any direction and stays inside the picture", () => {
  const cover = coverBetween({ x: 0.5, y: 0.75 }, { x: 0.25, y: 0.5 });
  assert.deepEqual(cover, { x: 0.25, y: 0.5, width: 0.25, height: 0.25 });
  assert.deepEqual(coverBetween({ x: -1, y: -1 }, { x: 2, y: 2 }), { x: 0, y: 0, width: 1, height: 1 });
  assert.equal(moveCover(cover, 5, 0).x, 0.75);
  assert.equal(moveCover(cover, 0, -5).y, 0);
  assert.equal(resizeCover(cover, 5, 0).width, 0.75);
  assert.equal(resizeCover(cover, -5, 0).width, 0.02);
});

test("covers always round outwards", () => {
  const box = toPixels({ x: 10.4, y: 10.6, width: 20.2, height: 5.1 }, 1.5, 1.5, 3);
  assert.ok(box.x <= 7.4 * 1.5 && box.y <= 7.6 * 1.5);
  assert.ok(box.x + box.width >= 33.6 * 1.5 && box.y + box.height >= 18.7 * 1.5);
});

test("a moved, added or missing private area is noticed", () => {
  const area = { x: 1, y: 2, width: 3, height: 4 };
  assert.equal(sameAreas([area], [{ ...area }]), true);
  assert.equal(sameAreas([area], [{ ...area, y: 3 }]), false);
  assert.equal(sameAreas([area], []), false);
});

test("corner colours survive small shifts and are never mistaken for each other", () => {
  assert.equal(pickMarkers(() => 0.99).length, 4);
  for (const color of markerColors) {
    assert.ok(isMarker(color.map(value => Math.abs(value - 60)), color));
    for (const other of markerColors) if (other !== color) assert.ok(!isMarker(other, color));
    assert.ok(!isMarker([255, 255, 255], color) && !isMarker([0, 0, 0], color) && !isMarker([128, 128, 128], color));
  }
});

test("encoding lowers quality, then size, until the picture fits", async () => {
  const tries = [];
  const encode = async (width, height, quality) => { tries.push([width, quality]); return { size: width * height * quality * 2 }; };
  const blob = await encodeWithin(encode, { width: 1000, height: 1000 });
  assert.ok(blob.size <= maxBytes);
  assert.deepEqual(tries, [[1000, 0.88], [1000, 0.76], [1000, 0.6], [750, 0.88]]);
  assert.equal(await encodeWithin(async () => ({ size: maxBytes + 1 }), { width: 10, height: 10 }), null);
  assert.equal(await encodeWithin(async () => null, { width: 10, height: 10 }), null);
});
