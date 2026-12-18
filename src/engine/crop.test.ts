import { expect, test } from "vite-plus/test";
import { cropText } from "./engine";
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
