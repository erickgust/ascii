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

export function fillLum(
  px: Uint8ClampedArray,
  out: Float32Array,
  cfg: AsciiSettings,
  flip: boolean,
): void {
  const bb = cfg.brightness * 2.55;
  const cc = cfg.contrast * 2.55;
  const cf = (259 * (cc + 255)) / (255 * (259 - cc));
  const ig = 1 / cfg.gamma;
  const pow = cfg.gamma !== 1;
  const inv = cfg.invert;
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    let lum = 0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2];
    lum = cf * (lum - 128) + 128 + bb;
    let t = lum / 255;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    if (pow) t = Math.pow(t, ig);
    if (inv) t = 1 - t;
    out[i] = flip ? 1 - t : t;
  }
}
