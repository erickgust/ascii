import { expect, test } from "vite-plus/test";
import {
  DEFAULTS,
  type Settings,
  engineSettings,
  inkColor,
  renderKey,
  settingsReducer,
} from "./settings";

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

test("fade replaces the single ink with a palette", () => {
  expect(inkColor(DEFAULTS)).toBe(DEFAULTS.fgColor);
  expect(engineSettings(DEFAULTS).fadePalette).toBeNull();
  const faded = { ...DEFAULTS, fade: true };
  expect(inkColor(faded)).toBeNull();
  expect(engineSettings(faded).fadePalette).toHaveLength(16);
});

test("fade leaves original colors alone", () => {
  const settings = engineSettings({ ...DEFAULTS, fade: true, colorMode: "original" });
  expect(settings.sampleColor).toBe(true);
  expect(settings.fadePalette).toBeNull();
});

test("engine settings drop view-only fields", () => {
  const keys = Object.keys(engineSettings(DEFAULTS));
  for (const key of ["colorMode", "fgColor", "bgColor", "zoom"]) expect(keys).not.toContain(key);
});

test.each<Partial<Settings>>([
  { zoom: 200 },
  { fps: 30 },
  { cropT: 0.1 },
  { cropB: 0.1 },
  { cropL: 0.1 },
  { cropR: 0.1 },
])("%o does not need a new render", (patch) => {
  expect(renderKey({ ...DEFAULTS, ...patch })).toBe(renderKey(DEFAULTS));
});

test.each<Partial<Settings>>([
  { columns: 200 },
  { charRatio: 0.45 },
  { colorMode: "original" },
  { fgColor: "#000000" },
  { bgColor: "#000000" },
  { edgeGlyphs: true },
  { fade: true },
])("%o needs a new render", (patch) => {
  expect(renderKey({ ...DEFAULTS, ...patch })).not.toBe(renderKey(DEFAULTS));
});
