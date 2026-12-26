const canvas = new OffscreenCanvas(1, 1);

export function capture(src: HTMLImageElement | HTMLVideoElement): ImageBitmap {
  const [width, height] =
    src instanceof HTMLVideoElement
      ? [src.videoWidth, src.videoHeight]
      : [src.naturalWidth, src.naturalHeight];
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser could not read the file. Reload the page and try again.");
  ctx.drawImage(src, 0, 0, width, height);
  return canvas.transferToImageBitmap();
}
