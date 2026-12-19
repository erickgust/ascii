import { expect, test } from "vite-plus/test";
import {
  AFFECTING_EXTERNAL_INDICES,
  CELL_H,
  CELL_W,
  cellVector,
  EXTERNAL_KERNELS,
  INTERNAL_KERNELS,
  kernelOffsets,
  MATCH_CACHE_LIMIT,
  ShapeMatcher,
} from "./shape-matcher";

test("kernel counts", () => {
  expect(INTERNAL_KERNELS).toHaveLength(6);
  expect(EXTERNAL_KERNELS).toHaveLength(10);
});

test("internal kernels are non-empty and inside the cell", () => {
  for (const kernel of INTERNAL_KERNELS) {
    expect(kernel.length).toBeGreaterThan(0);
    for (const [ox, oy] of kernel) {
      expect(ox).toBeGreaterThanOrEqual(0);
      expect(ox).toBeLessThan(CELL_W);
      expect(oy).toBeGreaterThanOrEqual(0);
      expect(oy).toBeLessThan(CELL_H);
    }
  }
});

test("external kernels are non-empty", () => {
  for (const kernel of EXTERNAL_KERNELS) expect(kernel.length).toBeGreaterThan(0);
});

test("affecting indices point at real external kernels", () => {
  expect(AFFECTING_EXTERNAL_INDICES).toHaveLength(6);
  for (const indices of AFFECTING_EXTERNAL_INDICES)
    for (const i of indices) expect(i).toBeLessThan(EXTERNAL_KERNELS.length);
});

test("lookup cache stays within its limit", () => {
  const matcher = new ShapeMatcher();
  Object.assign(matcher, { charVecs: [{ ch: "a", vec: [0, 0, 0, 0, 0, 0] }] });
  const cache = (matcher as unknown as { cache: Map<number, string> }).cache;
  const sv = new Array<number>(6);
  for (let i = 0; i < MATCH_CACHE_LIMIT + 1000; i++) {
    for (let k = 0; k < 6; k++) sv[k] = (((i >> (4 * k)) & 15) + 0.5) / 16;
    expect(matcher.lookup(sv)).toBe("a");
  }
  expect(cache.size).toBeLessThanOrEqual(MATCH_CACHE_LIMIT);
});

function referenceVector(
  lum: Float32Array,
  bigW: number,
  bigH: number,
  baseX: number,
  baseY: number,
  exp: number,
): number[] {
  const sv = new Array<number>(6);
  const ev = new Array<number>(10);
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
  return sv;
}

test.each([
  [12, 8, 2],
  [12, 8, 1],
  [12, 8, 3.7],
  [5, 4, 2],
  [2, 2, 6],
  [1, 1, 2],
])(
  "cellVector matches the tuple-based reference on a %ix%i grid with exponent %d",
  (cols, rows, exp) => {
    const bigW = cols * CELL_W;
    const bigH = rows * CELL_H;
    const lum = new Float32Array(bigW * bigH);
    let s = 7;
    for (let i = 0; i < lum.length; i++) {
      s = (s * 1103515245 + 12345) >>> 0;
      lum[i] = (s >>> 8) / 16777216;
    }
    const offsets = kernelOffsets(bigW);
    const sv = new Array<number>(6);
    const ev = new Array<number>(10);
    for (let gy = 0; gy < rows; gy++)
      for (let gx = 0; gx < cols; gx++) {
        const baseX = gx * CELL_W;
        const baseY = gy * CELL_H;
        cellVector(lum, bigW, bigH, offsets, baseX, baseY, exp, sv, ev);
        expect(sv).toEqual(referenceVector(lum, bigW, bigH, baseX, baseY, exp));
      }
  },
);
