import fontUrl from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2?url";
import { asciiHtml } from "./asciiHtml";
import { asciiSvg } from "./asciiSvg";
import { AsciiEngine, cropGrid, drawAscii } from "./engine/engine";
import type { AsciiResult, CropFractions, Source } from "./engine/types";
import { exportVideo } from "./exportVideo";
import {
  type FrameReply,
  type FrameRequest,
  type Look,
  messageOf,
  NO_OUTPUT,
  type RenderedFrame,
  type StillFormat,
  type VideoControl,
  type VideoJob,
} from "./frameProtocol";

const FONT_FAILED =
  "The ASCII font failed to load, so Shape mode cannot render. Switch Method to Lightness or reload the page.";

const engine = new AsciiEngine();
const preview = new OffscreenCanvas(1, 1);
let source: ImageBitmap | null = null;
let last: { frame: AsciiResult; look: Look } | null = null;
let ready: Promise<void> | undefined;

async function prepare(): Promise<void> {
  try {
    const face = new FontFace("JetBrains Mono", `url(${fontUrl})`, {
      weight: "700",
      featureSettings: '"calt" 0, "ccmp" 0',
    });
    (self as unknown as FontFaceSource).fonts.add(await face.load());
    engine.build();
  } catch (e) {
    console.error(e);
    throw new Error(FONT_FAILED);
  }
}

function setSource(next: ImageBitmap | null): void {
  source?.close();
  source = next;
}

function render(look: Look): RenderedFrame | null {
  const frame = source && engine.convert(source, look.settings);
  if (!frame) return null;
  last = { frame, look };
  drawAscii(preview, frame, look.ink, look.bg);
  const { text, cols, rows } = frame;
  return { bitmap: preview.transferToImageBitmap(), text, cols, rows };
}

async function png(frame: AsciiResult, { ink, bg }: Look): Promise<Blob> {
  const canvas = new OffscreenCanvas(1, 1);
  drawAscii(canvas, frame, ink, bg);
  try {
    return await canvas.convertToBlob({ type: "image/png" });
  } catch {
    throw new Error(
      `This browser could not create a PNG at ${canvas.width} × ${canvas.height}. Try a different Resolution or crop.`,
    );
  }
}

async function exportStill(format: StillFormat, crop: CropFractions): Promise<Blob> {
  if (!last) throw new Error(NO_OUTPUT);
  const { look } = last;
  const frame = cropGrid(last.frame, crop);
  switch (format) {
    case "png":
      return png(frame, look);
    case "html":
      return new Blob([asciiHtml(frame, look.ink, look.bg)], { type: "text/html" });
    case "svg": {
      const { default: inlineFont } =
        await import("@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2?inline");
      return new Blob([asciiSvg(frame, look.ink, look.bg, inlineFont)], { type: "image/svg+xml" });
    }
  }
}

function runVideoJob(job: VideoJob, port: MessagePort): Promise<Blob | null> {
  let cancelled = false;
  let settle: { resolve: (source: Source) => void; reject: (e: Error) => void } | undefined;
  const post = (reply: FrameReply) => port.postMessage(reply);
  port.onmessage = ({ data }: MessageEvent<VideoControl>) => {
    if (data.type === "cancel") cancelled = true;
    else if (data.type === "frame") settle?.resolve(data.source);
    else settle?.reject(new Error(data.message));
  };
  return exportVideo(engine, job, {
    seek: (time) =>
      new Promise((resolve, reject) => {
        settle = { resolve, reject };
        post({ type: "seek", time });
      }),
    onProgress: (done) => post({ type: "progress", done }),
    cancelled: () => cancelled,
  });
}

async function handle(request: FrameRequest, port: MessagePort): Promise<unknown> {
  switch (request.type) {
    case "ready":
      return (ready ??= prepare());
    case "source":
      last = null;
      return setSource(request.source);
    case "render":
      if (request.source) setSource(request.source);
      return render(request.look);
    case "still":
      return exportStill(request.format, request.crop);
    case "video":
      return runVideoJob(request.job, port);
  }
}

self.onmessage = async ({ data, ports: [port] }: MessageEvent<FrameRequest>) => {
  try {
    const value = await handle(data, port);
    const transfer = data.type === "render" && value ? [(value as RenderedFrame).bitmap] : [];
    port.postMessage({ type: "done", value } satisfies FrameReply, transfer);
  } catch (e) {
    port.postMessage({ type: "failed", message: messageOf(e) } satisfies FrameReply);
  }
};
