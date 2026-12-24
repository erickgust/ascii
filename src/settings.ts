import type { DitherMode } from "./engine/dither";
import { fadePalette } from "./engine/fade";
import type { ToneMode } from "./engine/tone";
import type { AsciiSettings, CharsetName, Method } from "./engine/types";

export type ColorMode = "mono" | "original" | "cyan" | "green" | "amber";

export interface Settings {
  columns: number;
  charRatio: number;
  method: Method;
  edgeContrast: number;
  brightness: number;
  contrast: number;
  gamma: number;
  charset: CharsetName;
  colorMode: ColorMode;
  invert: boolean;
  fgColor: string;
  bgColor: string;
  fps: number;
  zoom: number;
  cropT: number;
  cropB: number;
  cropL: number;
  cropR: number;
  tone: ToneMode;
  dither: DitherMode;
  edgeGlyphs: boolean;
  edgeThreshold: number;
  fade: boolean;
}

export const DEFAULTS: Settings = {
  columns: 120,
  charRatio: 0.6,
  method: "shape",
  edgeContrast: 2.0,
  brightness: 0,
  contrast: 0,
  gamma: 1.0,
  charset: "STANDARD",
  colorMode: "mono",
  invert: false,
  fgColor: "#eaf2fc",
  bgColor: "#2424e6",
  fps: 12,
  zoom: 100,
  cropT: 0,
  cropB: 0,
  cropL: 0,
  cropR: 0,
  tone: "none",
  dither: "none",
  edgeGlyphs: false,
  edgeThreshold: 0.28,
  fade: false,
};

const VIEW_ONLY = new Set(["zoom", "fps", "cropT", "cropB", "cropL", "cropR"]);

export function renderKey(s: Settings): string {
  return JSON.stringify(Object.entries(s).filter(([key]) => !VIEW_ONLY.has(key)));
}

export type SettingsAction = { type: "set"; patch: Partial<Settings> } | { type: "reset" };

export function settingsReducer(s: Settings, a: SettingsAction): Settings {
  return a.type === "reset" ? DEFAULTS : { ...s, ...a.patch };
}

const FIXED_INK_TOKEN: Partial<Record<ColorMode, string>> = {
  cyan: "--color-accent",
  green: "--color-phosphor",
  amber: "--color-amber",
};

const resolvedInk = new Map<string, string>();

function themeColor(token: string): string {
  let value = resolvedInk.get(token);
  if (value === undefined) {
    value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    resolvedInk.set(token, value);
  }
  return value;
}

function solidInk(s: Settings): string {
  const token = FIXED_INK_TOKEN[s.colorMode];
  return token ? themeColor(token) : s.fgColor;
}

export function inkColor(s: Settings): string | null {
  return s.colorMode === "original" || s.fade ? null : solidInk(s);
}

export function engineSettings(s: Settings): AsciiSettings {
  return {
    columns: s.columns,
    charRatio: s.charRatio,
    method: s.method,
    edgeContrast: s.edgeContrast,
    brightness: s.brightness,
    contrast: s.contrast,
    gamma: s.gamma,
    charset: s.charset,
    invert: s.invert,
    sampleColor: s.colorMode === "original",
    fadePalette: s.fade && s.colorMode !== "original" ? fadePalette(solidInk(s), s.bgColor) : null,
    tone: s.tone,
    dither: s.dither,
    edgeGlyphs: s.edgeGlyphs,
    edgeThreshold: s.edgeThreshold,
  };
}
