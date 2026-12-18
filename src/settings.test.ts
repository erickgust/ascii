import { expect, test } from "vite-plus/test";
import { DEFAULTS, engineSettings, settingsReducer } from "./settings";

test("set patches a copy", () => {
  const next = settingsReducer(DEFAULTS, { type: "set", patch: { columns: 200 } });
  expect(next).not.toBe(DEFAULTS);
  expect(next).toEqual({ ...DEFAULTS, columns: 200 });
});

test("reset returns the defaults", () => {
  expect(settingsReducer({ ...DEFAULTS, columns: 200 }, { type: "reset" })).toBe(DEFAULTS);
});

test("original color mode samples color", () => {
  expect(engineSettings({ ...DEFAULTS, colorMode: "original" }).sampleColor).toBe(true);
  expect(engineSettings({ ...DEFAULTS, colorMode: "mono" }).sampleColor).toBe(false);
});

test("engine settings drop view-only fields", () => {
  const keys = Object.keys(engineSettings(DEFAULTS));
  for (const key of ["colorMode", "fgColor", "bgColor", "zoom"]) expect(keys).not.toContain(key);
});
