export const MAX_EXPORT_FRAMES = 600;

export function planExport(duration: number, requestedFps: number): { fps: number; total: number } {
  if (!Number.isFinite(duration) || duration <= 0)
    throw new Error("This video has no known duration, so it cannot be exported.");
  const fps = Math.min(requestedFps, MAX_EXPORT_FRAMES / duration);
  const total = Math.min(Math.max(1, Math.ceil(duration * fps)), MAX_EXPORT_FRAMES);
  return { fps, total };
}
