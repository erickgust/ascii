export type ToneMode = "none" | "auto-levels" | "clahe";

const BINS = 256;

function bin(v: number): number {
  const b = (v * (BINS - 1)) | 0;
  return b < 0 ? 0 : b >= BINS ? BINS - 1 : b;
}

function clampTile(t: number, tiles: number): number {
  return t < 0 ? 0 : t >= tiles ? tiles - 1 : t;
}

export function applyTone(lum: Float32Array, w: number, h: number, mode: ToneMode): void {
  if (mode === "auto-levels") autoLevels(lum);
  else if (mode === "clahe") clahe(lum, w, h);
}

export function autoLevels(lum: Float32Array, lowPct = 0.02, highPct = 0.98): void {
  const hist = new Int32Array(BINS);
  for (let i = 0; i < lum.length; i++) hist[bin(lum[i])]++;
  const loCount = lowPct * lum.length;
  const hiCount = highPct * lum.length;
  let lo = 0;
  let hi = BINS - 1;
  let acc = 0;
  for (let b = 0; b < BINS; b++) {
    acc += hist[b];
    if (acc >= loCount) {
      lo = b;
      break;
    }
  }
  acc = 0;
  for (let b = 0; b < BINS; b++) {
    acc += hist[b];
    if (acc >= hiCount) {
      hi = b;
      break;
    }
  }
  const loV = lo / (BINS - 1);
  const range = hi / (BINS - 1) - loV;
  if (range <= 1e-4) return;
  const inv = 1 / range;
  for (let i = 0; i < lum.length; i++) {
    const t = (lum[i] - loV) * inv;
    lum[i] = t < 0 ? 0 : t > 1 ? 1 : t;
  }
}

export function clahe(
  lum: Float32Array,
  w: number,
  h: number,
  tilesX = 8,
  tilesY = 8,
  clipLimit = 2.5,
): void {
  const tileW = w / tilesX;
  const tileH = h / tilesY;
  const maps = new Float32Array(tilesX * tilesY * BINS);

  for (let ty = 0; ty < tilesY; ty++) {
    const y0 = Math.floor(ty * tileH);
    const y1 = ty === tilesY - 1 ? h : Math.floor((ty + 1) * tileH);
    for (let tx = 0; tx < tilesX; tx++) {
      const x0 = Math.floor(tx * tileW);
      const x1 = tx === tilesX - 1 ? w : Math.floor((tx + 1) * tileW);

      const hist = new Int32Array(BINS);
      let count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
          hist[bin(lum[i])]++;
          count++;
        }
      }

      const limit = Math.max(1, Math.floor((clipLimit * count) / BINS));
      let excess = 0;
      for (let b = 0; b < BINS; b++) {
        if (hist[b] > limit) {
          excess += hist[b] - limit;
          hist[b] = limit;
        }
      }
      const inc = Math.floor(excess / BINS);
      let rem = excess - inc * BINS;
      for (let b = 0; b < BINS; b++) {
        hist[b] += inc;
        if (rem > 0) {
          hist[b]++;
          rem--;
        }
      }

      const base = (ty * tilesX + tx) * BINS;
      const denom = count || 1;
      let acc = 0;
      for (let b = 0; b < BINS; b++) {
        acc += hist[b];
        maps[base + b] = acc / denom;
      }
    }
  }

  const left = new Int32Array(w);
  const right = new Int32Array(w);
  const weightX = new Float64Array(w);
  for (let x = 0; x < w; x++) {
    const fx = x / tileW - 0.5;
    const tx0 = Math.floor(fx);
    left[x] = clampTile(tx0, tilesX) * BINS;
    right[x] = clampTile(tx0 + 1, tilesX) * BINS;
    weightX[x] = fx - tx0;
  }

  for (let y = 0; y < h; y++) {
    const fy = y / tileH - 0.5;
    const ty0 = Math.floor(fy);
    const wy = fy - ty0;
    const upper = clampTile(ty0, tilesY) * tilesX * BINS;
    const lower = clampTile(ty0 + 1, tilesY) * tilesX * BINS;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      const b = bin(lum[i]);
      const l = left[x] + b;
      const r = right[x] + b;
      const wx = weightX[x];
      const v00 = maps[upper + l];
      const v01 = maps[lower + l];
      const top = v00 + (maps[upper + r] - v00) * wx;
      const bot = v01 + (maps[lower + r] - v01) * wx;
      lum[i] = top + (bot - top) * wy;
    }
  }
}
