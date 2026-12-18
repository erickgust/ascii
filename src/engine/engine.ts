import { ditherIndices } from "./dither";
import { gradientField } from "./edges";
import { lumAdjust } from "./luminance";
import {
  AFFECTING_EXTERNAL_INDICES,
  CELL_H,
  CELL_W,
  EXTERNAL_KERNELS,
  FONT_FAMILY,
  INTERNAL_KERNELS,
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

export function sourceSize(src: Source): [number, number] {
  return src instanceof HTMLVideoElement
    ? [src.videoWidth, src.videoHeight]
    : [src.naturalWidth, src.naturalHeight];
}

export function gridSize(sw: number, sh: number, columns: number): { cols: number; rows: number } {
  const aspect = (sh / sw) * (CELL_W / CELL_H);
  let cols = Math.max(8, Math.min(400, columns | 0));
  if (cols * cols * aspect > MAX_CELLS)
    cols = Math.max(8, Math.floor(Math.sqrt(MAX_CELLS / aspect)));
  const rows = Math.max(2, Math.round(cols * aspect));
  return { cols, rows };
}

function prepareDownscale(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
}

export class AsciiEngine {
  private matcher = new ShapeMatcher();
  private tmp = document.createElement("canvas");
  private lumBuffer = new Float32Array(0);

  async ready(): Promise<void> {
    const faces = await document.fonts.load(`700 ${CELL_H}px ${FONT_FAMILY}`);
    if (faces.length === 0) throw new Error(`Font not available: ${FONT_FAMILY}`);
    this.matcher.build();
  }

  convert(src: Source, cfg: AsciiSettings): AsciiResult | null {
    const [sw, sh] = sourceSize(src);
    if (!sw || !sh) return null;
    const { cols, rows } = gridSize(sw, sh, cfg.columns);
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
      ctx.drawImage(src, 0, 0, w, h);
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
    const adj = lumAdjust(cfg);
    const lum = new Float32Array(cols * rows);
    for (let i = 0, p = 0; i < lum.length; i++, p += 4)
      lum[i] = 1 - adj(px[p], px[p + 1], px[p + 2]);
    if (cfg.tone !== "none") applyTone(lum, cols, rows, cfg.tone);
    const idx = ditherIndices(lum, cols, rows, ramp.length, cfg.dither);

    const chars: string[][] = new Array(rows);
    const colors: string[][] | null = cfg.sampleColor ? new Array(rows) : null;
    let text = "";
    for (let y = 0; y < rows; y++) {
      const row: string[] = new Array(cols);
      const crow: string[] = new Array(cols);
      for (let x = 0; x < cols; x++) {
        const cell = y * cols + x;
        row[x] = ramp.charAt(idx[cell]);
        if (colors) {
          const i = cell * 4;
          crow[x] = `rgb(${px[i]},${px[i + 1]},${px[i + 2]})`;
        }
      }
      chars[y] = row;
      if (colors) colors[y] = crow;
      text += row.join("") + "\n";
    }
    return { chars, colors, text, cols, rows };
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

    const adj = lumAdjust(cfg);
    const pixelCount = bigW * bigH;
    if (this.lumBuffer.length < pixelCount) this.lumBuffer = new Float32Array(pixelCount);
    const lum = this.lumBuffer.subarray(0, pixelCount);
    for (let i = 0, p = 0; i < lum.length; i++, p += 4) lum[i] = adj(px[p], px[p + 1], px[p + 2]);
    if (cfg.tone !== "none") applyTone(lum, bigW, bigH, cfg.tone);

    const edges = cfg.edgeGlyphs
      ? gradientField(cellLuma(lum, cols, rows, bigW), cols, rows)
      : null;
    const exp = cfg.edgeContrast;
    const chars: string[][] = new Array(rows);
    const colors: string[][] | null = cfg.sampleColor ? new Array(rows) : null;
    const sv = new Array<number>(6);
    const ev = new Array<number>(10);
    let text = "";

    for (let gy = 0; gy < rows; gy++) {
      const row: string[] = new Array(cols);
      const crow: string[] = new Array(cols);
      const baseY = gy * CELL_H;
      for (let gx = 0; gx < cols; gx++) {
        const baseX = gx * CELL_W;

        for (let k = 0; k < 6; k++) {
          const ker = INTERNAL_KERNELS[k];
          let sum = 0;
          for (const [ox, oy] of ker) sum += lum[(baseY + oy) * bigW + baseX + ox];
          sv[k] = sum / ker.length;
        }

        if (exp > 1.001) {
          for (let k = 0; k < 10; k++) {
            const ker = EXTERNAL_KERNELS[k];
            let sum = 0;
            for (const [ox, oy] of ker) {
              const xx = Math.min(bigW - 1, Math.max(0, baseX + ox));
              const yy = Math.min(bigH - 1, Math.max(0, baseY + oy));
              sum += lum[yy * bigW + xx];
            }
            ev[k] = sum / ker.length;
          }
          for (let k = 0; k < 6; k++) {
            let mx = sv[k];
            for (const a of AFFECTING_EXTERNAL_INDICES[k]) if (ev[a] > mx) mx = ev[a];
            if (mx > 0) sv[k] = Math.pow(sv[k] / mx, exp) * mx;
          }
          let mx = 0;
          for (let k = 0; k < 6; k++) if (sv[k] > mx) mx = sv[k];
          if (mx > 0) for (let k = 0; k < 6; k++) sv[k] = Math.pow(sv[k] / mx, exp) * mx;
        }

        let ch = this.matcher.lookup(sv);
        const cell = gy * cols + gx;
        if (edges && edges.mag[cell] >= cfg.edgeThreshold) {
          const deg = (edges.dir[cell] * 180) / Math.PI + 90;
          ch = EDGE_GLYPHS[Math.round(((deg % 180) + 180) / 45) % 4];
        }
        row[gx] = ch;
        if (colors) {
          const ci = ((baseY + (CELL_H >> 1)) * bigW + baseX + (CELL_W >> 1)) * 4;
          crow[gx] = `rgb(${px[ci]},${px[ci + 1]},${px[ci + 2]})`;
        }
      }
      chars[gy] = row;
      if (colors) colors[gy] = crow;
      text += row.join("") + "\n";
    }
    return { chars, colors, text, cols, rows };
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

export function cropText(out: AsciiResult, crop: CropFractions): string {
  const { cols, rows } = out;
  const r0 = Math.min(rows - 1, Math.round(crop.top * rows));
  const r1 = Math.max(r0 + 1, rows - Math.round(crop.bottom * rows));
  const c0 = Math.min(cols - 1, Math.round(crop.left * cols));
  const c1 = Math.max(c0 + 1, cols - Math.round(crop.right * cols));
  if (r0 === 0 && c0 === 0 && r1 === rows && c1 === cols) return out.text;
  return (
    out.chars
      .slice(r0, r1)
      .map((row) => row.slice(c0, c1).join(""))
      .join("\n") + "\n"
  );
}

export const GLYPH_SIZE = 12;
const GLYPH_W = GLYPH_SIZE * 0.6;

export function drawAscii(
  canvas: HTMLCanvasElement,
  out: AsciiResult,
  fill: string | null,
  bg: string,
): void {
  const w = Math.round(out.cols * GLYPH_W);
  const h = Math.round(out.rows * GLYPH_SIZE);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.font = `700 ${GLYPH_SIZE}px ${FONT_FAMILY}`;
  ctx.textBaseline = "top";
  if (fill) ctx.fillStyle = fill;
  for (let y = 0; y < out.rows; y++) {
    const row = out.chars[y];
    const crow = out.colors?.[y];
    for (let x = 0; x < out.cols; x++) {
      if (row[x] === " ") continue;
      if (!fill && crow) ctx.fillStyle = crow[x];
      ctx.fillText(row[x], x * GLYPH_W, y * GLYPH_SIZE);
    }
  }
}
