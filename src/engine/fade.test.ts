import { expect, test } from "vite-plus/test";
import { fadeColor, fadePalette, textWithLevels } from "./fade";

test("palette runs from a quarter of the ink to the full ink", () => {
  const palette = fadePalette("#ffffff", "#000000");
  expect(palette).toHaveLength(16);
  expect(palette[0]).toBe("rgb(64,64,64)");
  expect(palette[15]).toBe("rgb(255,255,255)");
});

test("palette mixes each channel toward the background", () => {
  expect(fadePalette("#7cd4ff", "#2424e6")[0]).toBe("rgb(58,80,236)");
});

test("brighter cells get stronger ink", () => {
  const palette = fadePalette("#ffffff", "#000000");
  expect(fadeColor(palette, 0)).toBe(palette[0]);
  expect(fadeColor(palette, 0.5)).toBe(palette[8]);
  expect(fadeColor(palette, 1)).toBe(palette[15]);
});

test("levels follow the text as one hex digit per cell", () => {
  const palette = fadePalette("#ffffff", "#000000");
  const out = {
    chars: [
      ["a", " "],
      ["b", "c"],
    ],
    colors: [
      [palette[15], palette[9]],
      [palette[0], palette[10]],
    ],
    text: "a \nbc\n",
    cols: 2,
    rows: 2,
    lineHeight: 12,
  };
  expect(textWithLevels(out, palette)).toBe("a \nbc\n---LEVELS---\nf0\n0a");
  expect(textWithLevels(out, null)).toBe(out.text);
});
