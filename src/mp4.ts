import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_VERY_HIGH,
  canEncodeVideo,
} from "mediabunny";

export interface Mp4Writer {
  addFrame: (timestamp: number, duration: number) => Promise<void>;
  finish: () => Promise<Blob>;
  cancel: () => Promise<void>;
}

export async function openMp4(canvas: OffscreenCanvas): Promise<Mp4Writer> {
  const { width, height } = canvas;
  const quality = QUALITY_VERY_HIGH;
  if (!(await canEncodeVideo("avc", { width, height, quality })))
    throw new Error(
      `This browser cannot encode MP4 video at ${width} × ${height}. Try a different Resolution or crop, or another browser.`,
    );
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const source = new CanvasSource(canvas, { codec: "avc", quality });
  output.addVideoTrack(source);
  await output.start();
  return {
    addFrame: (timestamp, duration) => source.add(timestamp, duration),
    finish: async () => {
      await output.finalize();
      if (!target.buffer)
        throw new Error("The MP4 file could not be written. Try again, or lower the Resolution.");
      return new Blob([target.buffer], { type: "video/mp4" });
    },
    cancel: () => output.cancel(),
  };
}
