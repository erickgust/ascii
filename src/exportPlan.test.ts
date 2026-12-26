import { expect, test } from "vite-plus/test";
import { frameIndex, frameTime, planExport } from "./exportPlan";

test("keeps the requested fps for short clips", () => {
  expect(planExport(10, 12)).toEqual({ fps: 12, total: 120 });
});

test("lowers fps for long clips", () => {
  expect(planExport(100, 12)).toEqual({ fps: 6, total: 600 });
});

test("keeps the requested fps for long clips when uncapped", () => {
  expect(planExport(100, 12, Infinity)).toEqual({ fps: 12, total: 1200 });
});

test("always plans at least one frame", () => {
  expect(planExport(0.05, 12).total).toBe(1);
});

test.each([Infinity, NaN, 0])("rejects duration %s", (duration) => {
  expect(() => planExport(duration, 12)).toThrow(/no known duration.*Convert it to MP4/);
});

test("seeks just past the frame boundary", () => {
  expect(frameTime(0, 30, 2)).toBeGreaterThan(0);
  expect(frameTime(1, 30, 2)).toBeGreaterThan(1 / 30 + 0.0005);
  expect(frameTime(1, 30, 2)).toBeLessThan(1 / 30 + 0.005);
});

test("keeps the last seek inside the clip", () => {
  expect(frameTime(60, 30, 2)).toBeLessThan(2);
});

test.each([12, 24, 30])("every exported frame at %i fps has its own index", (fps) => {
  const indices = Array.from({ length: 60 }, (_, i) => frameIndex(frameTime(i, fps, 10), fps));
  expect(indices).toEqual(Array.from({ length: 60 }, (_, i) => i));
});

test("rounded video timestamps do not repeat a frame", () => {
  const indices = Array.from({ length: 60 }, (_, i) =>
    frameIndex(Math.floor((i / 30) * 1e6) / 1e6, 30),
  );
  expect(new Set(indices).size).toBe(60);
});

test("a 30 fps clip shows 12 frames per second at 12 fps", () => {
  const indices = Array.from({ length: 30 }, (_, i) => frameIndex(i / 30, 12));
  expect(new Set(indices).size).toBe(12);
});
