import { expect, test } from "vite-plus/test";
import { gradientField } from "./edges";

function diagonal(brightBelowRight: boolean): Float32Array {
  const n = 5;
  const lum = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) lum[y * n + x] = x + y > n - 1 === brightBelowRight ? 1 : 0;
  return lum;
}

test("gradient points toward the brighter side in image coordinates", () => {
  const field = gradientField(diagonal(true), 5, 5);
  const i = 2 * 5 + 2;
  expect(field.mag[i]).toBeGreaterThan(0.9);
  expect(field.dir[i]).toBeCloseTo(Math.PI / 4, 3);
});

test("flat image has no edges", () => {
  const field = gradientField(new Float32Array(25).fill(0.5), 5, 5);
  expect(Math.max(...field.mag)).toBe(0);
});

function field(w: number, h: number, f: (x: number, y: number) => number): Float32Array {
  const lum = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lum[y * w + x] = f(x, y);
  return lum;
}

test("faint noise on a flat image stays below any usable threshold", () => {
  const lum = field(16, 16, (x, y) => 0.5 + 0.01 * (((x * 7 + y * 13) % 3) - 1));
  expect(Math.max(...gradientField(lum, 16, 16).mag)).toBeLessThan(0.05);
});

test("a full black-to-white step scores 1", () => {
  const lum = field(6, 6, (x) => (x < 3 ? 0 : 1));
  expect(gradientField(lum, 6, 6).mag[2 * 6 + 2]).toBeCloseTo(1, 5);
});

test("a low-contrast step scores in proportion to its contrast", () => {
  const lum = field(6, 6, (x) => (x < 3 ? 0.5 : 0.55));
  expect(gradientField(lum, 6, 6).mag[2 * 6 + 2]).toBeCloseTo(0.05, 3);
});

test("magnitude never exceeds 1", () => {
  const lum = field(5, 5, (x, y) => (x + y > 4 ? 1 : 0));
  for (const m of gradientField(lum, 5, 5).mag) expect(m).toBeLessThanOrEqual(1);
});
