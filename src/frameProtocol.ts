import type { AsciiSettings, CropFractions } from "./engine/types";

export interface Look {
  settings: AsciiSettings;
  ink: string | null;
  bg: string;
}

export interface RenderedFrame {
  bitmap: ImageBitmap;
  text: string;
  cols: number;
  rows: number;
}

export type StillFormat = "png" | "html" | "svg";

export interface VideoJob {
  format: "zip" | "mp4";
  file: File;
  times: number[];
  fps: number;
  look: Look;
  crop: CropFractions;
}

export type FrameRequest =
  | { type: "ready" }
  | { type: "source"; source: ImageBitmap | null }
  | { type: "render"; source: ImageBitmap | null; look: Look }
  | { type: "still"; format: StillFormat; crop: CropFractions }
  | { type: "video"; job: VideoJob };

export type FrameReply =
  | { type: "done"; value: unknown }
  | { type: "failed"; message: string }
  | { type: "progress"; done: number }
  | { type: "seek"; time: number };

export type VideoControl =
  | { type: "cancel" }
  | { type: "frame"; source: ImageBitmap }
  | { type: "failed"; message: string };

export const NO_OUTPUT =
  "The ASCII output isn't ready yet. Try again, or switch Method to Lightness.";

export const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Reload the page and try again.";
