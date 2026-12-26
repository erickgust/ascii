import inlineFont from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2?inline";
import { expect, test } from "vite-plus/test";
import { asciiHtml } from "./asciiHtml";
import { asciiSvg } from "./asciiSvg";
import { GLYPH_SIZE } from "./engine/engine";
import type { AsciiResult } from "./engine/types";

const INK = "#ffffff";
const BG = "#000000";
const SIZE = 48;

const frame = (lines: string[]): AsciiResult => ({
  chars: lines.map((line) => line.split("")),
  colors: null,
  text: lines.join("\n") + "\n",
  cols: lines[0].length,
  rows: lines.length,
  lineHeight: GLYPH_SIZE,
});

const svg = (out: AsciiResult) => asciiSvg(out, INK, BG, inlineFont);

function html(out: AsciiResult): string {
  const page = new DOMParser().parseFromString(asciiHtml(out, INK, BG), "text/html");
  const art = new XMLSerializer().serializeToString(page.querySelector("pre")!);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
<style>@font-face{font-family:'JetBrains Mono';font-weight:700;src:url(${inlineFont})}</style>
<foreignObject width="100%" height="100%">${art}</foreignObject>
</svg>`;
}

async function inkedRows(picture: string): Promise<number[]> {
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(picture)}`;
  await image.decode();
  const ctx = new OffscreenCanvas(SIZE, SIZE).getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  return Array.from({ length: SIZE }, (_, y) => y).filter((y) =>
    ctx.getImageData(0, y, SIZE, 1).data.some((value, i) => i % 4 === 0 && value > 60),
  );
}

test.each([
  ["SVG", svg],
  ["HTML", html],
])(
  "the %s export keeps neighboring backticks level with a single one",
  async (_format, picture) => {
    const single = await inkedRows(picture(frame(["    ", "`   "])));
    expect(single).not.toEqual([]);
    expect(await inkedRows(picture(frame(["    ", "````"])))).toEqual(single);
  },
);
