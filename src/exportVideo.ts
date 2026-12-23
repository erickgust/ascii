import { AsciiEngine, cropGrid, drawAscii } from "./engine/engine";
import { textWithLevels } from "./engine/fade";
import type { AsciiResult, Source } from "./engine/types";
import { NO_OUTPUT, type VideoJob } from "./frameProtocol";
import { framesAt } from "./framesAt";
import type { Mp4Writer } from "./mp4";
import { openZip } from "./zipFrames";

export interface VideoHooks {
  seek: (time: number) => Promise<Source>;
  onProgress: (done: number) => void;
  cancelled: () => boolean;
}

async function* decode(file: File, times: number[]): AsyncGenerator<Source> {
  const { decodeFrames } = await import("./decodeFrames");
  yield* decodeFrames(file, times);
}

async function* asciiFrames(
  engine: AsciiEngine,
  { file, times, look, crop }: VideoJob,
  { seek, onProgress, cancelled }: VideoHooks,
): AsyncGenerator<AsciiResult> {
  let done = 0;
  for await (const source of framesAt(times, (t) => decode(file, t), seek)) {
    const out = engine.convert(source, look.settings);
    if ("close" in source) source.close();
    if (!out) throw new Error(NO_OUTPUT);
    yield cropGrid(out, crop);
    if (cancelled()) return;
    onProgress(++done);
  }
}

async function zipVideo(
  frames: AsyncGenerator<AsciiResult>,
  palette: string[] | null,
): Promise<Blob> {
  const zip = openZip();
  let i = 0;
  for await (const frame of frames)
    zip.add(`frame_${String(i++).padStart(4, "0")}.txt`, textWithLevels(frame, palette));
  return zip.finish();
}

async function mp4Video(
  frames: AsyncGenerator<AsciiResult>,
  { fps, look }: VideoJob,
  cancelled: () => boolean,
): Promise<Blob | null> {
  const canvas = new OffscreenCanvas(1, 1);
  let writer: Mp4Writer | undefined;
  let i = 0;
  try {
    for await (const frame of frames) {
      drawAscii(canvas, frame, look.ink, look.bg);
      writer ??= await (await import("./mp4")).openMp4(canvas);
      await writer.addFrame(i++ / fps, 1 / fps);
    }
    if (!cancelled() && writer) return await writer.finish();
  } catch (e) {
    await writer?.cancel();
    throw e;
  }
  await writer?.cancel();
  return null;
}

export async function exportVideo(
  engine: AsciiEngine,
  job: VideoJob,
  hooks: VideoHooks,
): Promise<Blob | null> {
  const frames = asciiFrames(engine, job, hooks);
  const blob = await (job.format === "zip"
    ? zipVideo(frames, job.look.settings.fadePalette)
    : mp4Video(frames, job, hooks.cancelled));
  return hooks.cancelled() ? null : blob;
}
