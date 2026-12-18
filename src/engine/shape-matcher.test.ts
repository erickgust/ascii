import { expect, test } from "vite-plus/test";
import {
  AFFECTING_EXTERNAL_INDICES,
  CELL_H,
  CELL_W,
  EXTERNAL_KERNELS,
  INTERNAL_KERNELS,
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
