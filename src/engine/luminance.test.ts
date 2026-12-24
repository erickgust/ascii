import { expect, test } from "vite-plus/test";
import { fillLum, lumAdjust } from "./luminance";
import type { AsciiSettings } from "./types";

const settings = (overrides: Partial<AsciiSettings> = {}): AsciiSettings => ({
  columns: 120,
  charRatio: 0.6,
  method: "shape",
  edgeContrast: 2,
  brightness: 0,
  contrast: 0,
  gamma: 1,
  charset: "STANDARD",
  invert: false,
  sampleColor: false,
  fadePalette: null,
  tone: "none",
  dither: "none",
  edgeGlyphs: false,
  edgeThreshold: 0.28,
  ...overrides,
});

test("defaults map white, black and green to their luma", () => {
  const lum = lumAdjust(settings());
  expect(lum(255, 255, 255)).toBeCloseTo(1);
  expect(lum(0, 0, 0)).toBeCloseTo(0);
  expect(lum(0, 255, 0)).toBeCloseTo(0.587);
});

test("invert flips the result", () => {
  const lum = lumAdjust(settings({ invert: true }));
  expect(lum(255, 255, 255)).toBeCloseTo(0);
  expect(lum(0, 0, 0)).toBeCloseTo(1);
});

test("max brightness clamps black to 1", () => {
  expect(lumAdjust(settings({ brightness: 100 }))(0, 0, 0)).toBeCloseTo(1);
});

test("min brightness clamps white to 0", () => {
  expect(lumAdjust(settings({ brightness: -100 }))(255, 255, 255)).toBeCloseTo(0);
});

test("gamma 2 brightens mid grey", () => {
  expect(lumAdjust(settings({ gamma: 2 }))(128, 128, 128)).toBeCloseTo(Math.sqrt(128 / 255));
});

test("positive contrast pushes light up and dark down", () => {
  const flat = lumAdjust(settings());
  const boosted = lumAdjust(settings({ contrast: 50 }));
  expect(boosted(200, 200, 200)).toBeGreaterThan(flat(200, 200, 200));
  expect(boosted(60, 60, 60)).toBeLessThan(flat(60, 60, 60));
});

function pixels(): Uint8ClampedArray {
  const px = new Uint8ClampedArray(4096 * 4);
  let s = 12345;
  for (let i = 0; i < px.length; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    px[i] = s >>> 24;
  }
  return px;
}

test.each([
  [{}, false],
  [{}, true],
  [{ brightness: -10, contrast: 30, invert: true }, false],
  [{ brightness: -10, contrast: 30, invert: true }, true],
  [{ brightness: 20, contrast: -40, gamma: 1.5 }, false],
  [{ gamma: 0.45, invert: true }, true],
])("fillLum matches lumAdjust exactly for %o, flip %s", (overrides, flip) => {
  const cfg = settings(overrides);
  const px = pixels();
  const adj = lumAdjust(cfg);
  const expected = new Float32Array(4096);
  for (let i = 0, p = 0; i < expected.length; i++, p += 4) {
    const v = adj(px[p], px[p + 1], px[p + 2]);
    expected[i] = flip ? 1 - v : v;
  }
  const out = new Float32Array(4096);
  fillLum(px, out, cfg, flip);
  expect(out).toEqual(expected);
});

test.each<Partial<AsciiSettings>>([
  { brightness: 20 },
  { contrast: 20 },
  { gamma: 2 },
  { invert: true },
])("changing only %o changes the output", (patch) => {
  const px = pixels();
  const before = new Float32Array(4096);
  const after = new Float32Array(4096);
  fillLum(px, before, settings(), false);
  fillLum(px, after, settings(patch), false);
  expect(after).not.toEqual(before);
});
