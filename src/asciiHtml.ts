import { GLYPH_SIZE } from "./engine/engine";
import { FONT_FAMILY } from "./engine/shape-matcher";
import type { AsciiResult } from "./engine/types";

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
}

function coloredRow(chars: string[], colors: string[]): string {
  let html = "";
  let run = "";
  let runColor = "";
  const flush = () => {
    const text = escapeHtml(run);
    html += runColor ? `<span style="color:${runColor}">${text}</span>` : text;
    run = "";
  };
  chars.forEach((char, x) => {
    if (char !== " " && colors[x] !== runColor) {
      if (run) flush();
      runColor = colors[x];
    }
    run += char;
  });
  flush();
  return html;
}

export function asciiHtml(out: AsciiResult, ink: string | null, bg: string): string {
  const { chars, colors, text } = out;
  const art =
    !ink && colors
      ? chars.map((row, y) => coloredRow(row, colors[y]) + "\n").join("")
      : escapeHtml(text);
  const style = [
    "margin:0",
    `background:${bg}`,
    ...(ink ? [`color:${ink}`] : []),
    `font:700 ${GLYPH_SIZE}px/1 ${FONT_FAMILY}`,
    "font-variant-ligatures:none",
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
