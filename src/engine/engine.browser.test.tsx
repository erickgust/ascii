import fontUrl from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2?url";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { drawAscii, GLYPH_SIZE, GLYPH_W } from "./engine";
import type { AsciiResult } from "./types";

const INK = "#eaf2fc";
const BG = "#2424e6";
const LINES = [
  "The quick @ brown fox jumps over the lazy dog ".repeat(3),
  "@%#*+=-:. ".repeat(13),
].map((line) => line.slice(0, 120));

afterEach(() => {
  document.head.querySelector("style[data-font]")?.remove();
  vi.restoreAllMocks();
});

const fontFace = (descriptors = "") =>
  `@font-face{font-family:"JetBrains Mono";font-weight:700;src:url(${fontUrl});${descriptors}}`;

async function loadFont(css: string): Promise<void> {
  const style = document.createElement("style");
  style.dataset.font = "";
  style.textContent = css;
  document.head.append(style);
  await document.fonts.load(`700 ${GLYPH_SIZE}px "JetBrains Mono"`, "a@");
}

const frame = (lines: string[], colors: string[][] | null = null): AsciiResult => ({
  chars: lines.map((line) => line.split("")),
  colors,
  text: lines.join("\n") + "\n",
  cols: lines[0].length,
  rows: lines.length,
  lineHeight: GLYPH_SIZE,
});

function drawn(out: AsciiResult, ink: string | null) {
  const fillText = vi.spyOn(OffscreenCanvasRenderingContext2D.prototype, "fillText");
  drawAscii(new OffscreenCanvas(1, 1), out, ink, BG);
  return fillText.mock.calls;
}

test("a single-color row is drawn at once", async () => {
  await loadFont(fontFace());
  expect(drawn(frame(LINES), INK)).toEqual(LINES.map((line, y) => [line, 0, y * GLYPH_SIZE]));
});

test("a row with characters of different widths is drawn one character at a time", async () => {
  await loadFont(fontFace() + fontFace("size-adjust:150%;unicode-range:U+40"));
  const cells = LINES.flatMap((line, y) =>
    line.split("").map((char, x) => [char, x * GLYPH_W, y * GLYPH_SIZE]),
  ).filter(([char]) => char !== " ");
  expect(drawn(frame(LINES), INK)).toEqual(cells);
});

test("a row with sampled colors draws each character in its own color", async () => {
  await loadFont(fontFace());
  const canvas = new OffscreenCanvas(1, 1);
  drawAscii(canvas, frame(["###"], [["#ff0000", "#00ff00", "#0000ff"]]), null, "#000000");
  const ctx = canvas.getContext("2d")!;
  const channels = [0, 1, 2].map((x) => {
    const { data } = ctx.getImageData(Math.ceil(x * GLYPH_W), 0, 6, GLYPH_SIZE);
    return ["red", "green", "blue"].filter((_, c) => data.some((v, i) => i % 4 === c && v > 0));
  });
  expect(channels).toEqual([["red"], ["green"], ["blue"]]);
});
