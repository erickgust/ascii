import { expect, test } from "vite-plus/test";
import { applyTone, autoLevels, clahe } from "./tone";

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
