import "@fontsource/jetbrains-mono/700.css";
import { strFromU8, unzipSync } from "fflate";
import {
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSource,
  Input,
  MP4,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
} from "mediabunny";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import type {} from "vite-plus/test/browser-playwright";
import { cdp, page, userEvent } from "vite-plus/test/browser/context";
import App from "./App";
import "./index.css";

const WIDTH = 320;
const HEIGHT = 160;
const CLIP_FPS = 12;

let root: Root;
let saved: Promise<File>[];

beforeEach(async () => {
  await page.viewport(1440, 900);
  saved = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const { href, download } = this;
    saved.push(
      fetch(href)
        .then((response) => response.blob())
        .then((blob) => new File([blob], download, { type: blob.type })),
    );
  });
  const host = document.createElement("div");
  host.id = "root";
  document.body.append(host);
  root = createRoot(host);
  root.render(<App />);
  await expect.element(page.getByRole("status")).toHaveTextContent("STANDBY");
});

afterEach(() => {
  root.unmount();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function paint(canvas: HTMLCanvasElement, shift: number): void {
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, WIDTH, 0);
  gradient.addColorStop(0, "black");
  gradient.addColorStop(1, "white");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "red";
  ctx.fillRect(shift * 200, 40, 80, 80);
}

function blankCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  return canvas;
}

async function picture(): Promise<File> {
  const canvas = blankCanvas();
  paint(canvas, 0.5);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
  return new File([blob!], "picture.png", { type: "image/png" });
}

async function clip(
  kind: "tagged" | "untagged",
  seconds = 1,
  format = new WebMOutputFormat(),
): Promise<File> {
  const canvas = blankCanvas();
  const target = new BufferTarget();
  const output = new Output({ format, target });
  const source = new CanvasSource(canvas, {
    codec: "vp8",
    quality: QUALITY_HIGH,
    onEncodedPacket: (_packet, meta) => {
      if (kind === "untagged" && meta?.decoderConfig) delete meta.decoderConfig.colorSpace;
    },
  });
  output.addVideoTrack(source);
  await output.start();
  const frames = seconds * CLIP_FPS;
  for (let i = 0; i < frames; i++) {
    paint(canvas, i / frames);
    await source.add(i / CLIP_FPS, 1 / CLIP_FPS);
  }
  await output.finalize();
  return new File([target.buffer!], "clip.webm", { type: "video/webm" });
}

async function soundOnly(): Promise<File> {
  const target = new BufferTarget();
  const output = new Output({ format: new WebMOutputFormat(), target });
  const source = new AudioBufferSource({ codec: "opus", quality: QUALITY_HIGH });
  output.addAudioTrack(source);
  await output.start();
  await source.add(new AudioBuffer({ length: 48_000, sampleRate: 48_000 }));
  await output.finalize();
  return new File([target.buffer!], "sound.webm", { type: "video/webm" });
}

const upload = (file: File) =>
  userEvent.upload(document.querySelector<HTMLInputElement>("input[type=file]")!, file);

async function load(file: File): Promise<void> {
  await upload(file);
  await expect.element(page.getByText("[SHAPE 120×36]")).toBeInTheDocument();
}

async function exported(name: string): Promise<File> {
  saved = [];
  await button(name).click();
  await vi.waitFor(() => expect(saved).toHaveLength(1), 10_000);
  return saved[0];
}

const lines = async (file: File) => (await file.text()).trimEnd().split("\n");

const unzipped = async (file: File) =>
  Object.values(unzipSync(new Uint8Array(await file.arrayBuffer()))).map((data) => strFromU8(data));

const button = (name: string) => page.getByRole("button", { name, exact: false });

const emulate = (name: string, value: string) =>
  cdp().send("Emulation.setEmulatedMedia", { features: [{ name, value }] });

async function swipeUp(x: number, y: number): Promise<void> {
  const frame = window.frameElement!.getBoundingClientRect();
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", distance?: number) =>
    cdp().send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        distance === undefined ? [] : [{ x: frame.left + x, y: frame.top + y - distance }],
    });
  await touch("touchStart", 0);
  for (let distance = 20; distance <= 160; distance += 20) await touch("touchMove", distance);
  await touch("touchEnd");
}

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(behind: Element, color: string): number {
  const ctx = blankCanvas().getContext("2d", { willReadFrequently: true })!;
  const flatten = (colors: string[]) => {
    for (const layer of colors) {
      ctx.fillStyle = layer;
      ctx.fillRect(0, 0, 1, 1);
    }
    return luminance([...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3));
  };
  const layers: string[] = [];
  for (let el: Element | null = behind; el; el = el.parentElement)
    layers.unshift(getComputedStyle(el).backgroundColor);
  const [dark, light] = [flatten(layers), flatten([...layers, color])].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

function textElements(): HTMLElement[] {
  const found: HTMLElement[] = [];
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const parent = texts.currentNode.parentElement!;
    if (texts.currentNode.textContent!.trim() && !parent.closest("[aria-hidden=true]"))
      found.push(parent);
  }
  return found;
}

const hardToRead = () =>
  textElements()
    .filter((el) => !el.closest(":disabled"))
    .filter((el) => contrast(el, getComputedStyle(el).color) < 4.5)
    .map((el) => el.textContent);

function canvasPixels(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0);
  return ctx.getImageData(0, 0, copy.width, copy.height).data;
}

test("a picture is drawn on the preview", async () => {
  await load(await picture());
  const canvas = document.querySelector("canvas")!;
  expect([canvas.width, canvas.height]).toEqual([864, 432]);
  expect(new Set(canvasPixels(canvas)).size).toBeGreaterThan(20);
});

test("the preview is smoothed only while it is shown below full size", async () => {
  await load(await picture());
  const canvas = document.querySelector("canvas")!;
  expect(canvas.getBoundingClientRect().width).toBeLessThan(canvas.width);
  expect(getComputedStyle(canvas).imageRendering).toBe("auto");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => canvas.getBoundingClientRect().width).toBeGreaterThan(canvas.width);
  expect(getComputedStyle(canvas).imageRendering).toBe("pixelated");
});

test("text export has one line per row", async () => {
  await load(await picture());
  const file = await exported("Export Text");
  expect(file.name).toBe("picture.txt");
  const rows = await lines(file);
  expect(rows).toHaveLength(36);
  expect(new Set(rows.join("")).size).toBeGreaterThan(5);
});

test("still exports share the preview size and text", async () => {
  await load(await picture());
  const png = await exported("Export PNG");
  const { width, height } = await createImageBitmap(png);
  expect([width, height]).toEqual([864, 432]);

  const html = await exported("Export HTML");
  expect(html.name).toBe("picture_ascii.html");
  const art = new DOMParser().parseFromString(await html.text(), "text/html").querySelector("pre");
  expect(art?.textContent.trimEnd().split("\n")).toHaveLength(36);

  const svg = await exported("Export SVG");
  expect(svg.type).toBe("image/svg+xml");
  const drawing = new DOMParser().parseFromString(await svg.text(), "image/svg+xml");
  expect(drawing.querySelectorAll("text")).toHaveLength(36);
  expect(drawing.documentElement.getAttribute("width")).toBe("864");
});

test("ZIP export has one text file per frame", async () => {
  await load(await clip("tagged"));
  const seeks = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set");
  const frames = await unzipped(await exported("Export ZIP"));
  expect(frames).toHaveLength(12);
  for (const frame of frames) expect(frame.trimEnd().split("\n")).toHaveLength(36);
  expect(new Set(frames).size).toBeGreaterThan(6);
  expect(seeks).not.toHaveBeenCalled();
});

test("ZIP export lists fade levels when Fade is on", async () => {
  await load(await clip("tagged"));
  await page.getByRole("button", { name: "Fade" }).click();
  const frames = await unzipped(await exported("Export ZIP"));
  for (const frame of frames) {
    const [text, levels] = frame.split("---LEVELS---\n");
    expect(text.trimEnd().split("\n")).toHaveLength(36);
    expect(levels.split("\n")).toHaveLength(36);
    expect(levels).toMatch(/^[0-9a-f\n]+$/);
  }
});

test("videos without color tags are exported by seeking", async () => {
  await load(await clip("untagged"));
  const seeks = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set");
  const frames = await unzipped(await exported("Export ZIP"));
  expect(seeks.mock.calls.length).toBeGreaterThanOrEqual(12);
  expect(frames).toHaveLength(12);
  expect(new Set(frames).size).toBeGreaterThan(6);
});

test("MP4 export keeps the length and the preview size", async () => {
  await load(await clip("tagged"));
  const input = new Input({
    source: new BlobSource(await exported("Export MP4")),
    formats: [MP4],
  });
  const track = await input.getPrimaryVideoTrack();
  expect(await input.computeDuration()).toBeCloseTo(1);
  expect(await track?.getDisplayWidth()).toBe(864);
  expect(await track?.getDisplayHeight()).toBe(432);
  input.dispose();
});

test("a cancelled export saves nothing", async () => {
  await load(await clip("tagged", 20));
  await button("Export MP4").click();
  await button("Cancel Export").click();
  await expect.element(button("Cancel Export")).not.toBeInTheDocument();
  expect(saved).toHaveLength(0);
  await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
});

test("a paused video keeps its position after an export that seeks", async () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, "play");
  await load(await clip("untagged"));
  await button("Pause").click();
  const video = play.mock.contexts[0] as HTMLVideoElement;
  video.currentTime = 0.25;
  await exported("Export ZIP");
  await expect.poll(() => video.currentTime).toBe(0.25);
  expect(video.paused).toBe(true);
});

test("buttons that cannot work during an export are disabled", async () => {
  await load(await clip("tagged", 20));
  const blocked = ["Export ZIP", "Export MP4", "Export Frame PNG", "Drop file", "Play"];
  await button("Export MP4").click();
  await expect.element(button("Cancel Export")).toBeEnabled();
  for (const name of blocked) await expect.element(button(name)).toBeDisabled();
  await expect.element(button("Copy to Clipboard")).toBeEnabled();
  await button("Cancel Export").click();
  await expect.element(button("Export MP4")).toBeEnabled();
});

test("a video without a picture shows an error", async () => {
  await upload(await soundOnly());
  await expect.element(page.getByRole("alert")).toMatchTextContent("Could not open sound.webm");
  await expect.element(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
  await expect.element(page.getByRole("status")).toHaveTextContent("STANDBY");
});

test("sliders and export progress stay visible in forced colors", async () => {
  await load(await clip("tagged", 20));
  await emulate("forced-colors", "active");
  try {
    const thumb = document.querySelector("input[type=range]")!.parentElement!;
    const { borderTopColor, borderTopWidth, backgroundColor } = getComputedStyle(thumb);
    expect(borderTopWidth).toBe("1px");
    expect(borderTopColor).not.toBe(backgroundColor);

    await button("Export MP4").click();
    await expect.element(page.getByRole("progressbar")).toBeInTheDocument();
    const indicator = document.querySelector("[role=progressbar] .bg-progress")!;
    expect(getComputedStyle(indicator).backgroundColor).not.toBe(backgroundColor);
    await button("Cancel Export").click();
    await expect.element(button("Export MP4")).toBeEnabled();
  } finally {
    await emulate("forced-colors", "none");
  }
});

test("text is readable before and after a file is loaded", async () => {
  expect(hardToRead()).toEqual([]);
  await load(await clip("tagged", 20));
  expect(hardToRead()).toEqual([]);
  await button("Export MP4").click();
  await expect.element(page.getByRole("progressbar")).toBeInTheDocument();
  expect(hardToRead()).toEqual([]);
  await button("Cancel Export").click();
  await expect.element(button("Export MP4")).toBeEnabled();
});

test("every control can be reached in a 320px wide window", async () => {
  await page.viewport(320, 640);
  await load(await picture());
  const controls = document.querySelectorAll("button, [role=combobox], input:not([type=file])");
  for (const control of controls) {
    const { left, right } = control.getBoundingClientRect();
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(320);
  }
  window.scrollTo(0, document.documentElement.scrollHeight);
  await expect.element(button("Copy to Clipboard")).toBeInViewport({ ratio: 1 });
});

test("a failed copy says what to do and stays in view", async () => {
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new DOMException("denied"));
  await load(await picture());
  await button("Copy to Clipboard").click();
  await expect.element(page.getByRole("alert")).toMatchTextContent("Allow clipboard access");
  document.querySelectorAll("aside")[1].scrollTo(0, 0);
  await expect.element(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
});

test("a copy without clipboard support says what to do", async () => {
  vi.spyOn(navigator, "clipboard", "get").mockReturnValue(undefined as never);
  await load(await picture());
  await button("Copy to Clipboard").click();
  await expect
    .element(page.getByRole("alert"), { timeout: 3000 })
    .toMatchTextContent("Could not copy");
});

test("the chosen option has a check mark", async () => {
  await page.getByRole("combobox", { name: "Mode" }).click();
  const option = (name: string) => page.getByRole("option", { name }).element();
  expect(option("Blueprint Ink").querySelector("svg")).not.toBeNull();
  expect(option("Original").querySelector("svg")).toBeNull();
});

test("the crop sliders crop the output", async () => {
  await load(await picture());
  await userEvent.click(page.getByRole("slider", { name: "Crop Left" }), { force: true });
  await userEvent.keyboard("{Home}{ArrowRight>10/}");
  await expect.element(page.getByText("[SHAPE 108×36]")).toBeInTheDocument();
});

test("dragging a crop handle crops the output", async () => {
  await load(await picture());
  const canvas = page.elementLocator(document.querySelector("canvas")!);
  const { width, height } = canvas.element().getBoundingClientRect();
  await userEvent.dragAndDrop(canvas, canvas, {
    force: true,
    sourcePosition: { x: 1, y: height / 2 },
    targetPosition: { x: width / 4, y: height / 2 },
  });
  await expect.element(page.getByText("[SHAPE 90×36]"), { timeout: 3000 }).toBeInTheDocument();
});

test("swiping over a slider scrolls the page and keeps the value", async () => {
  await page.viewport(320, 640);
  const slider = page.getByRole("slider", { name: "Brightness" });
  slider.element().scrollIntoView({ block: "center" });
  const before = window.scrollY;
  const { left, top } = slider.element().getBoundingClientRect();
  await swipeUp(left + 40, top + 4);
  await expect.poll(() => window.scrollY, { timeout: 3000 }).toBeGreaterThan(before);
  await expect.element(slider).toHaveAttribute("aria-valuenow", "0");
});

test("swiping over the edge of the preview does not crop it", async () => {
  await page.viewport(320, 640);
  await load(await picture());
  const canvas = document.querySelector("canvas")!;
  canvas.scrollIntoView({ block: "center" });
  const before = window.scrollY;
  const { left, bottom } = canvas.getBoundingClientRect();
  await swipeUp(left + 40, bottom - 3);
  await expect.poll(() => window.scrollY, { timeout: 3000 }).toBeGreaterThan(before);
  await expect.element(page.getByText("[SHAPE 120×36]")).toBeInTheDocument();
});

test("resetting the settings can be undone", async () => {
  await button("Invert").click();
  await button("Zoom in").click();
  await button("Reset Settings").click();
  await expect.element(button("Invert")).toHaveAttribute("aria-pressed", "false");
  await button("Undo Reset").click();
  await expect.element(button("Invert")).toHaveAttribute("aria-pressed", "true");
  await expect.element(page.getByText("125%")).toBeInTheDocument();
  await expect.element(button("Reset Settings")).toBeInTheDocument();
});

test("a double click on reset still resets", async () => {
  await button("Invert").click();
  await button("Reset Settings").dblClick();
  await expect.element(button("Undo Reset")).toBeInTheDocument();
  expect(button("Invert").element().getAttribute("aria-pressed")).toBe("false");
});

test("a change after a reset takes the undo away", async () => {
  await button("Invert").click();
  await button("Reset Settings").click();
  await button("Fade").click();
  await expect.element(button("Undo Reset")).not.toBeInTheDocument();
});

test("a video starts paused when reduced motion is requested", async () => {
  await emulate("prefers-reduced-motion", "reduce");
  try {
    await load(await clip("tagged"));
    await expect.element(button("Play")).toBeInTheDocument();
  } finally {
    await emulate("prefers-reduced-motion", "no-preference");
  }
});

test("a long file name is shown in full", async () => {
  const name = `${"long-name-".repeat(12)}.png`;
  await load(new File([await picture()], name, { type: "image/png" }));
  const { scrollWidth, clientWidth } = page.getByText(name).element();
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

test("focus moves to the progress bar and back to the export button", async () => {
  await load(await clip("tagged", 20));
  (button("Export MP4").element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByRole("progressbar"), { timeout: 3000 }).toHaveFocus();
  await expect.element(button("Cancel Export")).toBeInViewport({ ratio: 1 });
  expect(document.querySelector("[role=progressbar] button")).toBeNull();
  await userEvent.keyboard("{Tab}{Enter}");
  await expect.element(button("Export MP4"), { timeout: 3000 }).toHaveFocus();
});

test("finished exports, cancelled exports and copies are announced", async () => {
  vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const announced = (text: string) =>
    expect
      .poll(() => document.querySelector("[aria-live=polite]")?.textContent, { timeout: 3000 })
      .toBe(text);
  await load(await picture());
  await button("Export PNG").click();
  await announced("Exported picture_ascii.png");
  await button("Copy to Clipboard").click();
  await announced("Copied to clipboard");
  await expect.element(button("Copied")).toBeInTheDocument();
  await load(await clip("tagged", 20));
  await button("Export MP4").click();
  await button("Cancel Export").click();
  await announced("Export cancelled");
});

test("text is at least 12px and follows the browser font size", async () => {
  await load(await clip("tagged"));
  const smallest = () =>
    Math.min(...textElements().map((el) => parseFloat(getComputedStyle(el).fontSize)));
  expect(smallest()).toBeGreaterThanOrEqual(12);
  document.documentElement.style.fontSize = "32px";
  try {
    expect(smallest()).toBeGreaterThanOrEqual(24);
  } finally {
    document.documentElement.style.fontSize = "";
  }
});

test("control edges and slider tracks stand out from the panel", async () => {
  await load(await clip("tagged"));
  for (const control of document.querySelectorAll("button, [role=combobox]"))
    expect(
      contrast(control.parentElement!, getComputedStyle(control).borderTopColor),
      control.textContent,
    ).toBeGreaterThanOrEqual(3);
  for (const input of document.querySelectorAll("input[type=range]")) {
    const track = input.parentElement!.parentElement!;
    expect(
      contrast(track.parentElement!, getComputedStyle(track).backgroundColor),
    ).toBeGreaterThanOrEqual(3);
  }
});

test("the foreground picker shows only in the mode that uses it", async () => {
  const picker = page.getByText("Foreground");
  await expect.element(picker).toBeInTheDocument();
  await page.getByRole("combobox", { name: "Mode" }).click();
  await page.getByRole("option", { name: "Cyan" }).click();
  await expect.element(picker, { timeout: 3000 }).not.toBeInTheDocument();
});

test("the empty preview is hidden until a file is loaded", async () => {
  const canvas = document.querySelector("canvas")!;
  expect(canvas.checkVisibility()).toBe(false);
  await load(await picture());
  expect(canvas.checkVisibility()).toBe(true);
});

test("a video with no known duration shows no time", async () => {
  await load(await clip("tagged", 1, new WebMOutputFormat({ appendOnly: true })));
  await expect.element(page.getByText(/320 × 160 · VIDEO/), { timeout: 3000 }).toBeInTheDocument();
});

test("the zoom buttons show their limits and keep the focus", async () => {
  const zoomOut = button("Zoom out");
  await expect.element(zoomOut).not.toHaveAttribute("aria-disabled", "true");
  (zoomOut.element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}{Enter}{Enter}");
  await expect.element(page.getByText("25%")).toBeInTheDocument();
  await expect.element(zoomOut, { timeout: 3000 }).toHaveAttribute("aria-disabled", "true");
  await expect.element(zoomOut).toHaveFocus();
});

test("a new announcement is not cut short by an earlier one", async () => {
  vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  await load(await picture());
  await button("Export PNG").click();
  await expect.element(page.getByText("Exported picture_ascii.png")).toBeInTheDocument();
  await new Promise((done) => setTimeout(done, 900));
  await button("Copy to Clipboard").click();
  await expect.element(button("Copied")).toBeInTheDocument();
  await new Promise((done) => setTimeout(done, 700));
  expect(button("Copied").query()).not.toBeNull();
});

test("the zoom controls stay on one line at 900px", async () => {
  await page.viewport(900, 700);
  await load(await clip("tagged", 20));
  (page.getByRole("slider", { name: "Crop Left" }).element() as HTMLElement).focus();
  await userEvent.keyboard("{PageUp}");
  await expect.element(button("Reset Crop")).toBeInTheDocument();
  const top = (name: string) => button(name).element().getBoundingClientRect().top;
  expect(top("Zoom in")).toBe(top("Zoom out"));
});

test("the file size is never split across two lines", async () => {
  await load(await clip("tagged", 20));
  const box = page.getByText(/· VIDEO · /).element() as HTMLElement;
  const details = box.firstChild!;
  const size = document.createRange();
  size.setStart(details, details.textContent!.lastIndexOf("· ") + 2);
  size.setEnd(details, details.textContent!.length);
  for (let width = 300; width >= 120; width -= 10) {
    box.style.width = `${width}px`;
    expect(size.getClientRects(), `${width}px wide`).toHaveLength(1);
  }
});

test("a larger browser font does not shrink the sliders", async () => {
  const settingsPanel = document.querySelectorAll("aside")[1];
  const track = page.getByRole("slider", { name: "Brightness" }).element()
    .parentElement!.parentElement!;
  const usual = track.getBoundingClientRect().width;
  document.documentElement.style.fontSize = "24px";
  try {
    expect(track.getBoundingClientRect().width).toBeGreaterThanOrEqual(usual);
    expect(settingsPanel.scrollWidth).toBe(settingsPanel.clientWidth);
  } finally {
    document.documentElement.style.fontSize = "";
  }
});

test("the largest browser font still fits a phone", async () => {
  await page.viewport(390, 800);
  await load(await picture());
  document.documentElement.style.fontSize = "32px";
  try {
    for (const input of document.querySelectorAll("input[type=range]")) {
      const track = input.parentElement!.parentElement!;
      expect(track.getBoundingClientRect().width).toBeGreaterThan(100);
    }
    expect(document.documentElement.scrollWidth).toBe(390);
  } finally {
    document.documentElement.style.fontSize = "";
  }
});

test("holding Enter on Cancel does not start the export again", async () => {
  await load(await clip("tagged", 20));
  (button("Export MP4").element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByRole("progressbar"), { timeout: 3000 }).toHaveFocus();
  await userEvent.keyboard("{Tab}{Enter}");
  await expect.element(button("Export MP4"), { timeout: 3000 }).toHaveFocus();
  await cdp().send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    text: "\r",
    windowsVirtualKeyCode: 13,
    autoRepeat: true,
  });
  expect(page.getByRole("progressbar").query()).toBeNull();
});

test("the export button is in view when it gets the focus back", async () => {
  await page.viewport(640, 360);
  await load(await clip("tagged", 20));
  const zip = button("Export ZIP");
  (zip.element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByRole("progressbar"), { timeout: 3000 }).toHaveFocus();
  await userEvent.keyboard("{Tab}{Enter}");
  await expect.element(zip, { timeout: 3000 }).toHaveFocus();
  await expect.element(zip, { timeout: 3000 }).toBeInViewport({ ratio: 1 });
  const header = document.querySelectorAll("aside")[1].firstElementChild!;
  expect(zip.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
    header.getBoundingClientRect().bottom,
  );
});

test("a finished export leaves the focus on the control in use", async () => {
  await load(await clip("tagged", 20));
  await button("Export MP4").click();
  await expect.element(page.getByRole("progressbar"), { timeout: 3000 }).toHaveFocus();
  const gamma = page.getByRole("slider", { name: "Gamma" });
  (gamma.element() as HTMLElement).focus();
  await vi.waitFor(() => expect(saved).toHaveLength(1), 10_000);
  await expect.element(button("Export MP4")).toBeEnabled();
  await expect.element(gamma).toHaveFocus();
});
