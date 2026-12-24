import type { AsciiResult } from "./types";

const LEVELS = 16;
const MIN_STRENGTH = 0.25;

function channels(hex: string): number[] {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

export function fadePalette(ink: string, bg: string): string[] {
  const to = channels(ink);
  const from = channels(bg);
  return Array.from({ length: LEVELS }, (_, level) => {
    const strength = MIN_STRENGTH + ((1 - MIN_STRENGTH) * level) / (LEVELS - 1);
    return `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * strength)).join(",")})`;
  });
}

export function fadeColor(palette: string[], light: number): string {
  return palette[Math.round(light * (palette.length - 1))];
}

const LEVELS_DELIMITER = "---LEVELS---\n";

export function textWithLevels(out: AsciiResult, palette: string[] | null): string {
  const { chars, colors, text } = out;
  if (!palette || !colors) return text;
  const levels = colors.map((row, y) =>
    row
      .map((color, x) => (chars[y][x] === " " ? "0" : palette.indexOf(color).toString(16)))
      .join(""),
  );
  return text + LEVELS_DELIMITER + levels.join("\n");
}
