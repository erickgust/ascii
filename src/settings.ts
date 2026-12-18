import type { DitherMode } from "./engine/dither";
import type { ToneMode } from "./engine/tone";
import type { AsciiSettings, CharsetName, Method } from "./engine/types";

export type ColorMode = "mono" | "original" | "cyan" | "green" | "amber";

export interface Settings {
  columns: number;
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
}

export const DEFAULTS: Settings = {
  columns: 120,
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
};

export type SettingsAction = { type: "set"; patch: Partial<Settings> } | { type: "reset" };

export function settingsReducer(s: Settings, a: SettingsAction): Settings {
  return a.type === "reset" ? DEFAULTS : { ...s, ...a.patch };
}

const FIXED_INK: Partial<Record<ColorMode, string>> = {
  cyan: "#7cd4ff",
  green: "#3dff7a",
  amber: "#ffd27a",
};

export function inkColor(s: Settings): string | null {
  if (s.colorMode === "original") return null;
  return FIXED_INK[s.colorMode] ?? s.fgColor;
}

export function engineSettings(s: Settings): AsciiSettings {
  return {
    columns: s.columns,
    method: s.method,
    edgeContrast: s.edgeContrast,
    brightness: s.brightness,
    contrast: s.contrast,
    gamma: s.gamma,
    charset: s.charset,
    invert: s.invert,
    sampleColor: s.colorMode === "original",
    tone: s.tone,
    dither: s.dither,
    edgeGlyphs: s.edgeGlyphs,
    edgeThreshold: s.edgeThreshold,
  };
}
