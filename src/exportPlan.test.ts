import { expect, test } from "vite-plus/test";
import { planExport } from "./exportPlan";

test("keeps the requested fps for short clips", () => {
  expect(planExport(10, 12)).toEqual({ fps: 12, total: 120 });
});

test("lowers fps for long clips", () => {
  expect(planExport(100, 12)).toEqual({ fps: 6, total: 600 });
});

test("always plans at least one frame", () => {
  expect(planExport(0.05, 12).total).toBe(1);
});

test.each([Infinity, NaN, 0])("rejects duration %s", (duration) => {
  expect(() => planExport(duration, 12)).toThrow("no known duration");
});
