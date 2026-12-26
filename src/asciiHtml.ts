import { GLYPH_SIZE } from "./engine/engine";
import { FONT_FAMILY } from "./engine/shape-matcher";
import type { AsciiResult } from "./engine/types";
import { colorRuns, escapeMarkup, SEPARATE_GLYPHS } from "./markup";

function coloredRow(chars: string[], colors: string[]): string {
  return colorRuns(chars, colors)
    .map(({ text, color }) => {
      const escaped = escapeMarkup(text);
      return color ? `<span style="color:${color}">${escaped}</span>` : escaped;
    })
    .join("");
}

export function asciiHtml(out: AsciiResult, ink: string | null, bg: string): string {
  const { chars, colors, text } = out;
  const art =
    !ink && colors
      ? chars.map((row, y) => coloredRow(row, colors[y]) + "\n").join("")
      : escapeMarkup(text);
  const style = [
    "margin:0",
    `background:${bg}`,
    ...(ink ? [`color:${ink}`] : []),
    `font:700 ${GLYPH_SIZE}px/${out.lineHeight}px ${FONT_FAMILY}`,
    SEPARATE_GLYPHS,
  ].join(";");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>ASCII art</title>
</head>
<body style="margin:0;background:${bg}">
<pre style="${style}">${art}</pre>
</body>
</html>
`;
}
