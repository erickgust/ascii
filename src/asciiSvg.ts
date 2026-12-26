import { GLYPH_SIZE, GLYPH_W, canvasSize, glyphOffset } from "./engine/engine";
import { FONT_FAMILY } from "./engine/shape-matcher";
import type { AsciiResult } from "./engine/types";
import { colorRuns, escapeMarkup, SEPARATE_GLYPHS } from "./markup";

const BASELINE = GLYPH_SIZE * 0.772;

const escapeXml = (text: string) => escapeMarkup(text).replaceAll(">", "&gt;");
const px = (value: number) => Number(value.toFixed(2));

function coloredRow(chars: string[], colors: string[]): string {
  return colorRuns(chars, colors)
    .filter((run) => run.color)
    .map(
      ({ x, text, color }) =>
        `<tspan x="${px(x * GLYPH_W)}" fill="${color}">${escapeXml(text)}</tspan>`,
    )
    .join("");
}

export function asciiSvg(
  out: AsciiResult,
  ink: string | null,
  bg: string,
  fontUrl: string,
): string {
  const { chars, colors, cols, rows, lineHeight } = out;
  const [width, height] = canvasSize(cols, rows, lineHeight);
  const baseline = glyphOffset(lineHeight) + BASELINE;
  const lines = chars.map((row, y) => {
    const content = !ink && colors ? coloredRow(row, colors[y]) : escapeXml(row.join(""));
    return `<text x="0" y="${px(y * lineHeight + baseline)}">${content}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<style>@font-face{font-family:'JetBrains Mono';font-weight:700;src:url(${fontUrl}) format('woff2')}text{white-space:pre;text-rendering:geometricPrecision;${SEPARATE_GLYPHS}}</style>
<rect width="100%" height="100%" fill="${bg}"/>
<g font-family="${FONT_FAMILY}" font-weight="700" font-size="${GLYPH_SIZE}" xml:space="preserve"${ink ? ` fill="${ink}"` : ""}>
${lines.join("\n")}
</g>
</svg>
`;
}
