import { expect, test } from "vite-plus/test";
import { canvasSize, edgeGlyph, gridSize, lineHeightFor } from "./engine";

test("square source keeps requested columns", () => {
  expect(gridSize(1000, 1000, 100)).toEqual({ cols: 100, rows: 60 });
});

test.each([
  [0.6, 92, 12],
  [0.5, 76, 14.4],
  [0.45, 69, 16],
])("character ratio %f sets the rows and line height", (ratio, rows, lineHeight) => {
  expect(gridSize(1920, 976, 300, ratio)).toEqual({ cols: 300, rows });
  expect(lineHeightFor(ratio)).toBe(lineHeight);
  const [width, height] = canvasSize(300, rows, lineHeight);
  expect(width / height).toBeCloseTo(1920 / 976, 1);
  expect(height % 2).toBe(0);
});

test("caps cells for large grids", () => {
  expect(gridSize(1000, 1000, 400)).toEqual({ cols: 387, rows: 232 });
});

test("clamps columns to the minimum", () => {
  expect(gridSize(1000, 1000, 1)).toEqual({ cols: 8, rows: 5 });
});

test("truncates fractional columns", () => {
  expect(gridSize(1000, 1000, 120.9).cols).toBe(120);
});

test("clamps rows to the minimum", () => {
  expect(gridSize(10000, 100, 400).rows).toBe(2);
});

test.each([
  [1000, 1000],
  [100, 1000],
  [1000, 100],
  [1920, 1080],
])("%ix%i stays near the cell cap", (w, h) => {
  const { cols, rows } = gridSize(w, h, 400);
  expect(cols * rows).toBeLessThanOrEqual(90500);
  expect(cols).toBeGreaterThanOrEqual(8);
});

test.each([
  [0, "|"],
  [Math.PI, "|"],
  [Math.PI / 2, "—"],
  [-Math.PI / 2, "—"],
  [Math.PI / 4, "/"],
  [(-3 * Math.PI) / 4, "/"],
  [-Math.PI / 4, "\\"],
  [(3 * Math.PI) / 4, "\\"],
])("gradient direction %f draws %s", (dir, glyph) => {
  expect(edgeGlyph(dir)).toBe(glyph);
});
