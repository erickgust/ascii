import { expect, test } from "vite-plus/test";
import { applyTone, autoLevels, clahe } from "./tone";

const BINS = 256;

function bin(v: number): number {
  const b = (v * (BINS - 1)) | 0;
  return b < 0 ? 0 : b >= BINS ? BINS - 1 : b;
}

function referenceClahe(
  lum: Float32Array,
  w: number,
  h: number,
  maxTilesX = 8,
  maxTilesY = 8,
  clipLimit = 2.5,
): void {
  const tilesX = Math.min(maxTilesX, w);
  const tilesY = Math.min(maxTilesY, h);
  const tileW = w / tilesX;
  const tileH = h / tilesY;
  const maps: Float32Array[] = new Array(tilesX * tilesY);

  for (let ty = 0; ty < tilesY; ty++) {
    const y0 = Math.floor(ty * tileH);
    const y1 = ty === tilesY - 1 ? h : Math.floor((ty + 1) * tileH);
    for (let tx = 0; tx < tilesX; tx++) {
      const x0 = Math.floor(tx * tileW);
      const x1 = tx === tilesX - 1 ? w : Math.floor((tx + 1) * tileW);

      const hist = new Float64Array(BINS);
      let count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
          hist[bin(lum[i])]++;
          count++;
        }
      }

      const limit = (clipLimit * count) / BINS;
      let excess = 0;
      for (let b = 0; b < BINS; b++) {
        if (hist[b] > limit) {
          excess += hist[b] - limit;
          hist[b] = limit;
        }
      }
      const share = excess / BINS;
      for (let b = 0; b < BINS; b++) hist[b] += share;

      const map = new Float32Array(BINS);
      const denom = count || 1;
      let acc = 0;
      for (let b = 0; b < BINS; b++) {
        acc += hist[b];
        map[b] = acc / denom;
      }
      maps[ty * tilesX + tx] = map;
    }
  }

  const sample = (tx: number, ty: number, b: number): number => {
    const cx = tx < 0 ? 0 : tx >= tilesX ? tilesX - 1 : tx;
    const cy = ty < 0 ? 0 : ty >= tilesY ? tilesY - 1 : ty;
    return maps[cy * tilesX + cx][b];
  };

  for (let y = 0; y < h; y++) {
    const fy = y / tileH - 0.5;
    const ty0 = Math.floor(fy);
    const wy = fy - ty0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const b = bin(lum[i]);
      const fx = x / tileW - 0.5;
      const tx0 = Math.floor(fx);
      const wx = fx - tx0;
      const v00 = sample(tx0, ty0, b);
      const v10 = sample(tx0 + 1, ty0, b);
      const v01 = sample(tx0, ty0 + 1, b);
      const v11 = sample(tx0 + 1, ty0 + 1, b);
      const top = v00 + (v10 - v00) * wx;
      const bot = v01 + (v11 - v01) * wx;
      lum[i] = top + (bot - top) * wy;
    }
  }
}

const gradient = () => Float32Array.from({ length: 256 }, (_, i) => (i % 16) / 15);

test("autoLevels stretches to the full range", () => {
  const arr = Float32Array.from({ length: 100 }, (_, i) => 0.25 + (i / 99) * 0.5);
  autoLevels(arr);
  expect(Math.min(...arr)).toBe(0);
  expect(Math.max(...arr)).toBe(1);
});

test("autoLevels leaves a flat array unchanged", () => {
  const arr = new Float32Array(100).fill(0.5);
  autoLevels(arr);
  expect([...arr]).toEqual(new Array(100).fill(0.5));
});

test("applyTone none leaves values unchanged", () => {
  const arr = gradient();
  const copy = Float32Array.from(arr);
  applyTone(arr, 16, 16, "none");
  expect([...arr]).toEqual([...copy]);
});

test("clahe on a gradient stays finite and in range", () => {
  const arr = gradient();
  clahe(arr, 16, 16);
  expect(arr).toHaveLength(256);
  for (const v of arr) {
    expect(Number.isFinite(v)).toBe(true);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
  }
});

test("clahe on a flat array stays finite and in range", () => {
  const arr = new Float32Array(256).fill(0.5);
  clahe(arr, 16, 16);
  for (const v of arr) {
    expect(Number.isFinite(v)).toBe(true);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
  }
});

test("applyTone clahe matches calling clahe directly", () => {
  const viaApply = gradient();
  const direct = gradient();
  applyTone(viaApply, 16, 16, "clahe");
  clahe(direct, 16, 16);
  expect([...viaApply]).toEqual([...direct]);
});

test.each([
  [16, 16],
  [8, 2],
  [1, 1],
  [17, 9],
  [120, 41],
])("clahe at %ix%i matches the reference output", (w, h) => {
  const input = Float32Array.from({ length: w * h }, (_, i) => ((i * 7919) % 1009) / 1008);
  const expected = Float32Array.from(input);
  const actual = Float32Array.from(input);
  referenceClahe(expected, w, h);
  clahe(actual, w, h);
  expect(actual).toEqual(expected);
});

test.each([
  [20, 7],
  [20, 2],
  [60, 20],
  [120, 41],
  [320, 108],
  [180, 105],
  [360, 210],
  [1080, 615],
])("clahe keeps flat greys close to their own level at %ix%i", (w, h) => {
  for (const level of [0, 0.1, 0.25, 0.5, 0.75, 1]) {
    const arr = new Float32Array(w * h).fill(level);
    clahe(arr, w, h);
    for (const value of [arr[0], arr[(h >> 1) * w + (w >> 1)], arr[arr.length - 1]])
      expect(Math.abs(value - level)).toBeLessThan(0.02);
  }
});
