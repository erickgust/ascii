import type { AsciiSettings } from "./types";

export type LumFn = (r: number, g: number, b: number) => number;

export function lumAdjust(cfg: AsciiSettings): LumFn {
  const bb = cfg.brightness * 2.55;
  const cc = cfg.contrast * 2.55;
  const cf = (259 * (cc + 255)) / (255 * (259 - cc));
  const ig = 1 / cfg.gamma;
  const inv = cfg.invert;
  return (r, g, b) => {
    let lum = 0.299 * r + 0.587 * g + 0.114 * b;
    lum = cf * (lum - 128) + 128 + bb;
    let t = lum / 255;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    t = Math.pow(t, ig);
    return inv ? 1 - t : t;
  };
}

const WEIGHT_R = 299;
const WEIGHT_G = 587;
const WEIGHT_B = 114;
const WEIGHT_SCALE = 1000;

let table = new Float32Array(0);
let tableKey = "";

function lumTable(cfg: AsciiSettings, flip: boolean): Float32Array {
  const key = [cfg.brightness, cfg.contrast, cfg.gamma, cfg.invert, flip].join();
  if (key === tableKey) return table;
  const adjust = lumAdjust(cfg);
  table = Float32Array.from({ length: 255 * WEIGHT_SCALE + 1 }, (_, i) => {
    const gray = i / WEIGHT_SCALE;
    const t = adjust(gray, gray, gray);
    return flip ? 1 - t : t;
  });
  tableKey = key;
  return table;
}

export function fillLum(
  px: Uint8ClampedArray,
  out: Float32Array,
  cfg: AsciiSettings,
  flip: boolean,
): void {
  const lum = lumTable(cfg, flip);
  for (let i = 0, p = 0; i < out.length; i++, p += 4)
    out[i] = lum[WEIGHT_R * px[p] + WEIGHT_G * px[p + 1] + WEIGHT_B * px[p + 2]];
}
