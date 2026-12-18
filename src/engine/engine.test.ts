import { expect, test } from "vite-plus/test";
import { gridSize } from "./engine";

test("square source keeps requested columns", () => {
  expect(gridSize(1000, 1000, 100)).toEqual({ cols: 100, rows: 60 });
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
