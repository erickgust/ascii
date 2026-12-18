import { expect, test } from "vite-plus/test";
import { type DitherMode, ditherIndices } from "./dither";

const modes: DitherMode[] = ["none", "bayer", "blue-noise", "atkinson", "floyd-steinberg"];

test.each(modes)("%s keeps indices inside the ramp", (mode) => {
  const w = 16;
  const h = 16;
  const lum = Float32Array.from({ length: w * h }, (_, i) => (i % 17) / 16);
  const out = ditherIndices(lum, w, h, 5, mode);
  expect(out).toHaveLength(w * h);
  expect(Math.max(...out)).toBeLessThanOrEqual(4);
});

test.each(modes)("%s maps pure black and white to the ramp ends", (mode) => {
  const black = ditherIndices(new Float32Array(64), 8, 8, 5, mode);
  const white = ditherIndices(new Float32Array(64).fill(1), 8, 8, 5, mode);
  expect(Math.max(...black)).toBe(0);
  expect(Math.min(...white)).toBe(4);
});
