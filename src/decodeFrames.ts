import { BlobSource, Input, MATROSKA, MP4, QTFF, VideoSampleSink, WEBM } from "mediabunny";
import type { FrameSource } from "./engine/types";

export async function* decodeFrames(file: Blob, times: number[]): AsyncGenerator<FrameSource> {
  const input = new Input({
    source: new BlobSource(file),
    formats: [MP4, QTFF, WEBM, MATROSKA],
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error("The video track cannot be decoded.");
    const first = await track.getFirstTimestamp();
    const samples = new VideoSampleSink(track).samplesAtTimestamps(
      times.map((t) => Math.max(t, first)),
    );
    for await (const sample of samples) {
      if (!sample) throw new Error("The decoder returned no frame.");
      try {
        yield {
          width: sample.displayWidth,
          height: sample.displayHeight,
          draw: (ctx, w, h) => sample.draw(ctx, 0, 0, w, h),
        };
      } finally {
        sample.close();
      }
    }
  } finally {
    input.dispose();
  }
}
