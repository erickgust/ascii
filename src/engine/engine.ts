import { ditherIndices } from "./dither";
import { gradientField } from "./edges";
import { fadeColor } from "./fade";
import { fillLum } from "./luminance";
import {
  CELL_H,
  CELL_W,
  cellVector,
  FONT_FAMILY,
  kernelOffsets,
  ShapeMatcher,
} from "./shape-matcher";
import { applyTone } from "./tone";
import {
  CHARSETS,
  type AsciiResult,
  type AsciiSettings,
  type CropFractions,
  type Source,
} from "./types";

const MAX_CELLS = 90000;

const EDGE_GLYPHS = ["—", "\\", "|", "/"];

export function edgeGlyph(dir: number): string {
  const deg = (dir * 180) / Math.PI + 90;
  return EDGE_GLYPHS[Math.round(((deg % 180) + 180) / 45) % 4];
}

export function gridSize(
  sw: number,
  sh: number,
  columns: number,
  charRatio = CELL_W / CELL_H,
): { cols: number; rows: number } {
  const aspect = (sh / sw) * charRatio;
  let cols = Math.max(8, Math.min(400, columns | 0));
  if (cols * cols * aspect > MAX_CELLS)
    cols = Math.max(8, Math.floor(Math.sqrt(MAX_CELLS / aspect)));
  const rows = Math.max(2, Math.round(cols * aspect));
  return { cols, rows };
}

function prepareDownscale(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number): void {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
}

export class AsciiEngine {
  private matcher = new ShapeMatcher();
  private tmp = new OffscreenCanvas(1, 1);
  private lumBuffer = new Float32Array(0);

  build(): void {
    this.matcher.build();
  }

  convert(src: Source, cfg: AsciiSettings): AsciiResult | null {
    const { cols, rows } = gridSize(src.width, src.height, cfg.columns, cfg.charRatio);
    return cfg.method === "shape"
      ? this.convertShape(src, cols, rows, cfg)
      : this.convertLightness(src, cols, rows, cfg);
  }

  private sample(src: Source, w: number, h: number): Uint8ClampedArray | null {
    if (this.tmp.width !== w) this.tmp.width = w;
    if (this.tmp.height !== h) this.tmp.height = h;
    const ctx = this.tmp.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    try {
      prepareDownscale(ctx, w, h);
      if ("draw" in src) src.draw(ctx, w, h);
      else ctx.drawImage(src, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h).data;
    } catch {
      return null;
    }
  }

  private convertLightness(
    src: Source,
    cols: number,
    rows: number,
    cfg: AsciiSettings,
  ): AsciiResult | null {
    const px = this.sample(src, cols, rows);
    if (!px) return null;

    const ramp = CHARSETS[cfg.charset];
    const lum = new Float32Array(cols * rows);
    fillLum(px, lum, cfg, true);
    if (cfg.tone !== "none") applyTone(lum, cols, rows, cfg.tone);
    const edges = cfg.edgeGlyphs ? gradientField(lum, cols, rows) : null;
    const idx = ditherIndices(lum, cols, rows, ramp.length, cfg.dither);

    const chars: string[][] = new Array(rows);
    const palette = cfg.fadePalette;
    const colors: string[][] | null = cfg.sampleColor || palette ? new Array(rows) : null;
    let text = "";
    for (let y = 0; y < rows; y++) {
      const row: string[] = new Array(cols);
      const crow: string[] = new Array(cols);
      for (let x = 0; x < cols; x++) {
        const cell = y * cols + x;
        row[x] =
          edges && edges.mag[cell] >= cfg.edgeThreshold
            ? edgeGlyph(edges.dir[cell])
            : ramp.charAt(idx[cell]);
        if (palette) crow[x] = fadeColor(palette, 1 - lum[cell]);
        else if (colors) {
          const i = cell * 4;
          crow[x] = `rgb(${px[i]},${px[i + 1]},${px[i + 2]})`;
        }
      }
      chars[y] = row;
      if (colors) colors[y] = crow;
      text += row.join("") + "\n";
    }
    return { chars, colors, text, cols, rows, lineHeight: lineHeightFor(cfg.charRatio) };
  }

  private convertShape(
    src: Source,
    cols: number,
    rows: number,
    cfg: AsciiSettings,
  ): AsciiResult | null {
    if (!this.matcher.ready) return null;
    const bigW = cols * CELL_W;
    const bigH = rows * CELL_H;
    const px = this.sample(src, bigW, bigH);
    if (!px) return null;

    const pixelCount = bigW * bigH;
    if (this.lumBuffer.length < pixelCount) this.lumBuffer = new Float32Array(pixelCount);
    const lum = this.lumBuffer.subarray(0, pixelCount);
    fillLum(px, lum, cfg, false);
    if (cfg.tone !== "none") applyTone(lum, bigW, bigH, cfg.tone);

    const light = cfg.edgeGlyphs || cfg.fadePalette ? cellLuma(lum, cols, rows, bigW) : null;
    const edges = cfg.edgeGlyphs && light ? gradientField(light, cols, rows) : null;
    const exp = cfg.edgeContrast;
    const chars: string[][] = new Array(rows);
    const palette = cfg.fadePalette;
    const colors: string[][] | null = cfg.sampleColor || palette ? new Array(rows) : null;
    const sv = new Array<number>(6);
    const ev = new Array<number>(10);
    const offsets = kernelOffsets(bigW);
    let text = "";

    for (let gy = 0; gy < rows; gy++) {
      const row: string[] = new Array(cols);
      const crow: string[] = new Array(cols);
      const baseY = gy * CELL_H;
      for (let gx = 0; gx < cols; gx++) {
        const baseX = gx * CELL_W;

        cellVector(lum, bigW, bigH, offsets, baseX, baseY, exp, sv, ev);

        let ch = this.matcher.lookup(sv);
        const cell = gy * cols + gx;
        if (edges && edges.mag[cell] >= cfg.edgeThreshold) {
          ch = edgeGlyph(edges.dir[cell]);
        }
        row[gx] = ch;
        if (palette && light) crow[gx] = fadeColor(palette, light[cell]);
        else if (colors) {
          const ci = ((baseY + (CELL_H >> 1)) * bigW + baseX + (CELL_W >> 1)) * 4;
          crow[gx] = `rgb(${px[ci]},${px[ci + 1]},${px[ci + 2]})`;
        }
      }
      chars[gy] = row;
      if (colors) colors[gy] = crow;
      text += row.join("") + "\n";
    }
    return { chars, colors, text, cols, rows, lineHeight: lineHeightFor(cfg.charRatio) };
  }
}

function cellLuma(lum: Float32Array, cols: number, rows: number, bigW: number): Float32Array {
  const out = new Float32Array(cols * rows);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      let sum = 0;
      for (let oy = 0; oy < CELL_H; oy++) {
        const start = (gy * CELL_H + oy) * bigW + gx * CELL_W;
        for (let ox = 0; ox < CELL_W; ox++) sum += lum[start + ox];
      }
      out[gy * cols + gx] = sum / (CELL_W * CELL_H);
    }
  }
  return out;
}

type TextGrid = Pick<AsciiResult, "text" | "cols" | "rows">;

function cropBounds({ cols, rows }: TextGrid, crop: CropFractions) {
  const r0 = Math.min(rows - 1, Math.round(crop.top * rows));
  const r1 = Math.max(r0 + 1, rows - Math.round(crop.bottom * rows));
  const c0 = Math.min(cols - 1, Math.round(crop.left * cols));
  const c1 = Math.max(c0 + 1, cols - Math.round(crop.right * cols));
  return { r0, r1, c0, c1, full: r0 === 0 && c0 === 0 && r1 === rows && c1 === cols };
}

export function cropGrid(out: AsciiResult, crop: CropFractions): AsciiResult {
  const { r0, r1, c0, c1, full } = cropBounds(out, crop);
  if (full) return out;
  const cut = (grid: string[][]) => grid.slice(r0, r1).map((row) => row.slice(c0, c1));
  return {
    chars: cut(out.chars),
    colors: out.colors && cut(out.colors),
    text: cropText(out, crop),
    cols: c1 - c0,
    rows: r1 - r0,
    lineHeight: out.lineHeight,
  };
}

export function cropText(out: TextGrid, crop: CropFractions): string {
  const { r0, r1, c0, c1, full } = cropBounds(out, crop);
  if (full) return out.text;
  const lines = out.text.split("\n").slice(r0, r1);
  return lines.map((line) => line.slice(c0, c1) + "\n").join("");
}

export const GLYPH_SIZE = 12;
export const GLYPH_W = GLYPH_SIZE * 0.6;

export function lineHeightFor(charRatio: number): number {
  return Number((GLYPH_W / charRatio).toFixed(2));
}

export function glyphOffset(lineHeight: number): number {
  return (lineHeight - GLYPH_SIZE) / 2;
}

const evenPixels = (length: number) => Math.ceil(Math.round(length) / 2) * 2;

export function canvasSize(cols: number, rows: number, lineHeight: number): [number, number] {
  return [evenPixels(cols * GLYPH_W), evenPixels(rows * lineHeight)];
}

const MAX_ROW_DRIFT = 0.1;

function spaceToGrid(ctx: OffscreenCanvasRenderingContext2D): void {
  ctx.letterSpacing = "0px";
  ctx.letterSpacing = `${GLYPH_W - ctx.measureText(" ").width}px`;
}

function fitsGrid(ctx: OffscreenCanvasRenderingContext2D, line: string): boolean {
  return Math.abs(ctx.measureText(line).width - line.length * GLYPH_W) < MAX_ROW_DRIFT;
}

export function drawAscii(
  canvas: OffscreenCanvas,
  out: AsciiResult,
  fill: string | null,
  bg: string,
): void {
  const [w, h] = canvasSize(out.cols, out.rows, out.lineHeight);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.font = `700 ${GLYPH_SIZE}px ${FONT_FAMILY}`;
  spaceToGrid(ctx);
  ctx.textBaseline = "top";
  if (fill) ctx.fillStyle = fill;
  const top = glyphOffset(out.lineHeight);
  for (let y = 0; y < out.rows; y++) {
    const row = out.chars[y];
    const crow = out.colors?.[y];
    const rowTop = top + y * out.lineHeight;
    const line = row.join("");
    if (fill && fitsGrid(ctx, line)) {
      ctx.fillText(line, 0, rowTop);
      continue;
    }
    for (let x = 0; x < out.cols; x++) {
      if (row[x] === " ") continue;
      if (!fill && crow) ctx.fillStyle = crow[x];
      ctx.fillText(row[x], x * GLYPH_W, rowTop);
    }
  }
}
