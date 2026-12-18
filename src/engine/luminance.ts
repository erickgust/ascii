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
