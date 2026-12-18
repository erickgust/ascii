import { expect, test } from "vite-plus/test";
import { lumAdjust } from "./luminance";
import type { AsciiSettings } from "./types";

const settings = (overrides: Partial<AsciiSettings> = {}): AsciiSettings => ({
  columns: 120,
  method: "shape",
  edgeContrast: 2,
  brightness: 0,
  contrast: 0,
  gamma: 1,
  charset: "STANDARD",
  invert: false,
  sampleColor: false,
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
