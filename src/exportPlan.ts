export const MAX_EXPORT_FRAMES = 600;

export function planExport(
  duration: number,
  requestedFps: number,
  maxFrames = MAX_EXPORT_FRAMES,
): { fps: number; total: number } {
  if (!Number.isFinite(duration) || duration <= 0)
    throw new Error(
      "This video has no known duration, so only single frames can be exported. Convert it to MP4 to export the whole clip.",
    );
  const fps = Math.min(requestedFps, maxFrames / duration);
  const total = Math.min(Math.max(1, Math.ceil(duration * fps)), maxFrames);
  return { fps, total };
}

const SEEK_MARGIN = 0.001;

export function frameTime(index: number, fps: number, duration: number): number {
  return Math.min(duration - SEEK_MARGIN, index / fps + SEEK_MARGIN);
}

export function frameIndex(time: number, fps: number): number {
  return Math.floor((time + SEEK_MARGIN) * fps);
}
