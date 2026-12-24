import type { DitherMode } from "./dither";
import type { ToneMode } from "./tone";

export type Method = "shape" | "lightness";

export type CharsetName = "STANDARD" | "DETAILED" | "BLOCKS" | "DOTS" | "MINIMAL" | "BINARY";

export interface FrameSource {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

export type Source = HTMLImageElement | HTMLVideoElement | FrameSource;

export interface AsciiSettings {
  columns: number;
  charRatio: number;
  method: Method;
  edgeContrast: number;
  brightness: number;
  contrast: number;
  gamma: number;
  charset: CharsetName;
  invert: boolean;
  sampleColor: boolean;
  fadePalette: string[] | null;
  tone: ToneMode;
  dither: DitherMode;
  edgeGlyphs: boolean;
  edgeThreshold: number;
}

export interface AsciiResult {
  chars: string[][];
  colors: string[][] | null;
  text: string;
  cols: number;
  rows: number;
  lineHeight: number;
}

export interface CropFractions {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const CHARSETS: Record<CharsetName, string> = {
  STANDARD: "@%#*+=-:. ",
  DETAILED: "@#BWM8&$0OQLCJUYXzcvunxrjft|()1[]?-_+~<>i!lI;:,. ",
  BLOCKS: "█▓▒░ ",
  DOTS: "●•:. ",
  MINIMAL: "#=:. ",
  BINARY: "10",
};
