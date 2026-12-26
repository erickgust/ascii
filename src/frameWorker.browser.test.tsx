import "@fontsource/jetbrains-mono/700.css";
import { expect, test } from "vite-plus/test";
import type { Method } from "./engine/types";
import { engineReady, renderFrame } from "./frameClient";
import { DEFAULTS, engineSettings } from "./settings";

const INK = "#ffffff";
const BG = "#000000";
const FONT = "700 12px 'JetBrains Mono'";

async function noiseAboveGradient(): Promise<ImageBitmap> {
  const canvas = new OffscreenCanvas(120, 60);
  const ctx = canvas.getContext("2d")!;
  let seed = 7;
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      seed = (seed * 48271) % 2147483647;
      const gray = y < canvas.height / 2 ? seed % 256 : x * 2;
      ctx.fillStyle = `rgb(${gray},${gray},${gray})`;
      ctx.fillRect(x, y, 1, 1);
    }
  return createImageBitmap(canvas);
}

function pixels(
  width: number,
  height: number,
  draw: (ctx: OffscreenCanvasRenderingContext2D) => void,
) {
  const ctx = new OffscreenCanvas(width, height).getContext("2d")!;
  draw(ctx);
  return ctx.getImageData(0, 0, width, height).data;
}

test.each<Method>(["shape", "lightness"])(
  "%s characters look the same in a row as on their own",
  async (method) => {
    await engineReady();
    await document.fonts.load(FONT);
    const settings = engineSettings({ ...DEFAULTS, method });
    const { bitmap, text } = (await renderFrame(
      { settings, ink: INK, bg: BG },
      await noiseAboveGradient(),
    ))!;
    const { width, height } = bitmap;
    const shown = pixels(width, height, (ctx) => ctx.drawImage(bitmap, 0, 0));
    const alone = pixels(width, height, (ctx) => {
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = INK;
      ctx.font = FONT;
      ctx.textBaseline = "top";
      text.split("\n").forEach((row, y) => {
        row.split("").forEach((char, x) => ctx.fillText(char, x * 7.2, y * 12));
      });
    });
    const wrong = shown.filter((value, i) => Math.abs(value - alone[i]) > 32).length;
    expect(wrong / shown.length).toBeLessThan(0.001);
  },
);
