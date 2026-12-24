import { expect, test } from "vite-plus/test";
import { canvasSize, cropGrid, cropText } from "./engine";
import type { AsciiResult } from "./types";

function grid(cols: number, rows: number): AsciiResult {
  const chars = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_, x) => String((y * cols + x) % 10)),
  );
  return {
    chars,
    colors: null,
    text: chars.map((r) => r.join("") + "\n").join(""),
    cols,
    rows,
    lineHeight: 16,
  };
}

const none = { top: 0, bottom: 0, left: 0, right: 0 };

test("no crop returns the original text", () => {
  const g = grid(10, 4);
  expect(cropText(g, none)).toBe(g.text);
});

test("crop removes rows and columns by fraction", () => {
  const out = cropText(grid(10, 4), { top: 0.25, bottom: 0.25, left: 0.2, right: 0.3 });
  expect(out).toBe("23456\n23456\n");
});

test("extreme crop keeps one cell", () => {
  const out = cropText(grid(10, 4), { top: 0.95, bottom: 0.95, left: 0.95, right: 0.95 });
  expect(out).toBe("9\n");
});

test("cropped grid keeps colors aligned with characters", () => {
  const g = grid(10, 4);
  g.colors = g.chars.map((row, y) => row.map((_, x) => `${x},${y}`));
  const out = cropGrid(g, { top: 0.25, bottom: 0.5, left: 0.2, right: 0.6 });
  expect(out).toEqual({
    chars: [["2", "3"]],
    colors: [["2,1", "3,1"]],
    text: "23\n",
    cols: 2,
    rows: 1,
    lineHeight: 16,
  });
});

test.each([
  [120, 864],
  [124, 894],
  [1, 8],
])("%i columns draw on an even %ipx canvas", (cols, width) => {
  expect(canvasSize(cols, 5, 12)).toEqual([width, 60]);
});
