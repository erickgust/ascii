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
