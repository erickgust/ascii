import {
  type DragEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { asciiHtml } from "./asciiHtml";
import { asciiSvg } from "./asciiSvg";
import { InputPanel } from "./components/InputPanel";
import { type Crop, type CropSide, PreviewStage } from "./components/PreviewStage";
import { type ExportProgress, SettingsPanel } from "./components/SettingsPanel";
import { AsciiEngine, cropGrid, cropText, drawAscii } from "./engine/engine";
import { textWithLevels } from "./engine/fade";
import { MAX_EXPORT_FRAMES, frameIndex, frameTime, planExport } from "./exportPlan";
import type { AsciiResult, Source } from "./engine/types";
import { framesAt } from "./framesAt";
import type { Mp4Writer } from "./mp4";
import type { Status } from "./status";
import {
  DEFAULTS,
  type Settings,
  engineSettings,
  inkColor,
  renderKey,
  settingsReducer,
} from "./settings";
import { openZip } from "./zipFrames";

interface Media {
  status: Status;
  type: "image" | "video" | null;
  name: string;
  meta: string;
}

const CROP_KEY = { top: "cropT", bottom: "cropB", left: "cropL", right: "cropR" } as const;
const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" } as const;
const NO_OUTPUT = "The ASCII output isn't ready yet. Try again, or switch Method to Lightness.";
const CANCELLED = new Error("Export cancelled.");
const FONT_FAILED =
  "The ASCII font failed to load, so Shape mode cannot render. Switch Method to Lightness or reload the page.";

function cropOf(s: Settings): Crop {
  return { top: s.cropT, bottom: s.cropB, left: s.cropL, right: s.cropR };
}

function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}

function fmtTime(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, "") || "ascii";
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function seekTo(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("The video stopped responding while exporting."));
    }, 10000);
    const cleanup = () => {
      clearTimeout(timer);
      v.removeEventListener("seeked", onSeeked);
      v.removeEventListener("error", onError);
    };
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("video seek failed"));
    };
    v.addEventListener("seeked", onSeeked);
    v.addEventListener("error", onError);
    v.currentTime = t;
  });
}

async function* decode(file: File, times: number[]): AsyncGenerator<Source> {
  const { decodeFrames } = await import("./decodeFrames");
  yield* decodeFrames(file, times);
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export default function App() {
  const [settings, dispatch] = useReducer(settingsReducer, DEFAULTS);
  const [media, setMedia] = useState<Media>({ status: "standby", type: null, name: "", meta: "" });
  const [paused, setPaused] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [copied, setCopied] = useState(false);
  const [grid, setGrid] = useState({ cols: 0, rows: 0 });
  const [engine] = useState(() => new AsciiEngine());

  const settingsRef = useRef(settings);
  const sourceRef = useRef<Source | null>(null);
  const fileRef = useRef<File | null>(null);
  const urlRef = useRef<string | null>(null);
  const lastRef = useRef<AsciiResult | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const centerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const set = (patch: Partial<Settings>) => dispatch({ type: "set", patch });
  const exporting = progress !== null;
  const isVideo = media.type === "video";
  const outputKey = renderKey(settings);

  const layout = useCallback(() => {
    const cv = canvasRef.current;
    const cont = centerRef.current;
    if (!cv || !cont || !lastRef.current) return;
    const fit = Math.min(
      (cont.clientWidth * 0.9) / cv.width,
      (cont.clientHeight * 0.82) / cv.height,
    );
    const scale = (fit * settingsRef.current.zoom) / 100;
    cv.style.width = `${cv.width * scale}px`;
    cv.style.height = "auto";
    cv.style.imageRendering = scale * window.devicePixelRatio < 1 ? "auto" : "pixelated";
  }, []);

  const render = useCallback((): AsciiResult | null => {
    const src = sourceRef.current;
    const cv = canvasRef.current;
    if (!src || !cv) return null;
    const s = settingsRef.current;
    const out = engine.convert(src, engineSettings(s));
    if (!out) return null;
    lastRef.current = out;
    drawAscii(cv, out, inkColor(s), s.bgColor);
    layout();
    setGrid((g) =>
      g.cols === out.cols && g.rows === out.rows ? g : { cols: out.cols, rows: out.rows },
    );
    return out;
  }, [engine, layout]);

  const currentText = (): string => {
    const out = lastRef.current ?? render();
    return out ? cropText(out, cropOf(settingsRef.current)) : "";
  };

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (media.status !== "ready" || (isVideo && !paused)) return;
    const id = requestAnimationFrame(() => render());
    return () => cancelAnimationFrame(id);
  }, [outputKey, media.status, isVideo, paused, render]);

  useEffect(() => {
    layout();
  }, [settings.zoom, layout]);

  useEffect(() => {
    const video = sourceRef.current;
    if (media.status !== "ready" || !isVideo || paused || exporting) return;
    if (!(video instanceof HTMLVideoElement)) return;

    let shownFrame = -1;
    let shownKey = "";
    const renderAt = (time: number) => {
      const s = settingsRef.current;
      const frame = frameIndex(time, s.fps);
      const key = renderKey(s);
      if (frame === shownFrame && key === shownKey) return;
      shownFrame = frame;
      shownKey = key;
      render();
    };

    if (typeof video.requestVideoFrameCallback !== "function") {
      let id = 0;
      const loop = () => {
        renderAt(video.currentTime);
        id = requestAnimationFrame(loop);
      };
      id = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(id);
    }

    let handle = 0;
    const onFrame: VideoFrameRequestCallback = (_now, { mediaTime }) => {
      renderAt(mediaTime);
      handle = video.requestVideoFrameCallback(onFrame);
    };
    handle = video.requestVideoFrameCallback(onFrame);
    return () => video.cancelVideoFrameCallback(handle);
  }, [media.status, isVideo, paused, exporting, render]);

  useEffect(() => {
    engine
      .ready()
      .then(() => {
        if (sourceRef.current) render();
      })
      .catch((e) => {
        console.error(e);
        setEngineError(FONT_FAILED);
      });
  }, [engine, render]);

  useEffect(() => {
    window.addEventListener("resize", layout);
    return () => window.removeEventListener("resize", layout);
  }, [layout]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const loadFile = (file: File) => {
    if (exporting) return;
    setNotice(null);
    set({ cropT: 0, cropB: 0, cropL: 0, cropR: 0 });
    if (sourceRef.current instanceof HTMLVideoElement) sourceRef.current.pause();
    sourceRef.current = null;
    lastRef.current = null;
    const cv = canvasRef.current;
    cv?.getContext("2d")?.clearRect(0, 0, cv.width, cv.height);
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(file);
    urlRef.current = url;
    fileRef.current = file;
    setMedia({ status: "loading", type: null, name: file.name, meta: "decoding…" });

    const fail = () => {
      if (urlRef.current !== url) return;
      setMedia((m) => ({ ...m, status: "standby", meta: "decode failed" }));
      setNotice(`Could not open ${file.name}. Use an image or video your browser can play.`);
    };

    if (file.type.startsWith("video")) {
      const v = document.createElement("video");
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.crossOrigin = "anonymous";
      v.onloadeddata = () => {
        if (urlRef.current !== url) return;
        sourceRef.current = v;
        setPaused(false);
        setMedia({
          status: "ready",
          type: "video",
          name: file.name,
          meta: `${v.videoWidth} × ${v.videoHeight} · ${fmtTime(v.duration)} · VIDEO ${fmtBytes(file.size)}`,
        });
        v.play().catch(() => setPaused(true));
      };
      v.onerror = fail;
      v.src = url;
    } else {
      const img = new Image();
      img.onload = () => {
        if (urlRef.current !== url) return;
        sourceRef.current = img;
        setMedia({
          status: "ready",
          type: "image",
          name: file.name,
          meta: `${img.naturalWidth} × ${img.naturalHeight} · IMAGE · ${fmtBytes(file.size)}`,
        });
      };
      img.onerror = fail;
      img.src = url;
    }
  };

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setDragOver(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      setDragOver(false);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files[0];
      if (f) loadFile(f);
    },
  };

  const playPause = () => {
    if (exporting) return;
    const v = sourceRef.current;
    if (!(v instanceof HTMLVideoElement)) return;
    if (paused) {
      void v.play();
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  };

  const setCrop = (side: CropSide, f: number) => {
    const s = settingsRef.current;
    const value = Math.max(0, Math.min(0.95 - s[CROP_KEY[OPPOSITE[side]]], f));
    set({ [CROP_KEY[side]]: value } as Partial<Settings>);
  };

  const startCrop = (side: CropSide, e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const move = (ev: globalThis.PointerEvent) => {
      const r = stage.getBoundingClientRect();
      const f = {
        top: (ev.clientY - r.top) / r.height,
        bottom: (r.bottom - ev.clientY) / r.height,
        left: (ev.clientX - r.left) / r.width,
        right: (r.right - ev.clientX) / r.width,
      }[side];
      setCrop(side, f);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const renderFrames = async (
    v: HTMLVideoElement,
    snapshot: Settings,
    maxFrames: number,
    onFrame: (frame: AsciiResult, index: number, fps: number) => void | Promise<void>,
  ) => {
    const file = fileRef.current;
    if (!file) return;
    const { fps, total } = planExport(v.duration, snapshot.fps, maxFrames);
    const times = Array.from({ length: total }, (_, i) => frameTime(i, fps, v.duration));
    const seek = async (time: number): Promise<Source> => {
      await seekTo(v, time);
      return v;
    };
    const wasPaused = paused;
    v.pause();
    setPaused(true);
    cancelRef.current = false;
    setProgress({ done: 0, total, fps });
    try {
      let i = 0;
      for await (const source of framesAt(times, (t) => decode(file, t), seek)) {
        const out = engine.convert(source, engineSettings(snapshot));
        if (!out) throw new Error(NO_OUTPUT);
        await onFrame(cropGrid(out, cropOf(snapshot)), i, fps);
        if (cancelRef.current) throw CANCELLED;
        setProgress({ done: ++i, total, fps });
      }
    } finally {
      setProgress(null);
      if (!wasPaused) {
        void v.play();
        setPaused(false);
      }
    }
  };

  const exportZip = async (v: HTMLVideoElement) => {
    const zip = openZip();
    const snapshot = settingsRef.current;
    const { fadePalette } = engineSettings(snapshot);
    await renderFrames(v, snapshot, MAX_EXPORT_FRAMES, (frame, i) => {
      zip.add(`frame_${String(i).padStart(4, "0")}.txt`, textWithLevels(frame, fadePalette));
    });
    download(zip.finish(), `${baseName(media.name)}_ascii.zip`);
  };

  const exportMp4 = async (v: HTMLVideoElement) => {
    const snapshot = settingsRef.current;
    const canvas = document.createElement("canvas");
    const video: { writer?: Mp4Writer } = {};
    try {
      await renderFrames(v, snapshot, Infinity, async (frame, i, fps) => {
        drawAscii(canvas, frame, inkColor(snapshot), snapshot.bgColor);
        video.writer ??= await (await import("./mp4")).openMp4(canvas);
        await video.writer.addFrame(i / fps, 1 / fps);
      });
      if (video.writer) download(await video.writer.finish(), `${baseName(media.name)}_ascii.mp4`);
    } catch (e) {
      await video.writer?.cancel();
      throw e;
    }
  };

  const reportExportError = (e: unknown) => {
    if (e !== CANCELLED) setNotice(messageOf(e));
  };

  const exportVideo = () => {
    const src = sourceRef.current;
    if (media.status !== "ready" || exporting || !(src instanceof HTMLVideoElement)) return;
    setNotice(null);
    exportMp4(src).catch(reportExportError);
  };

  const exportPrimary = () => {
    if (media.status !== "ready" || exporting) return;
    setNotice(null);
    const src = sourceRef.current;
    if (src instanceof HTMLVideoElement) exportZip(src).catch(reportExportError);
    else {
      const text = currentText();
      if (text) download(new Blob([text], { type: "text/plain" }), `${baseName(media.name)}.txt`);
      else setNotice(NO_OUTPUT);
    }
  };

  const currentFrame = () => {
    if (media.status !== "ready" || exporting) return null;
    setNotice(null);
    const s = settingsRef.current;
    const ink = inkColor(s);
    const out = lastRef.current ?? render();
    if (!out || (!ink && !out.colors)) {
      setNotice(NO_OUTPUT);
      return null;
    }
    return { frame: cropGrid(out, cropOf(s)), ink, bg: s.bgColor };
  };

  const exportPng = () => {
    const current = currentFrame();
    if (!current) return;
    const canvas = document.createElement("canvas");
    drawAscii(canvas, current.frame, current.ink, current.bg);
    canvas.toBlob((blob) => {
      if (blob) download(blob, `${baseName(media.name)}_ascii.png`);
      else
        setNotice(
          `This browser could not create a PNG at ${canvas.width} × ${canvas.height}. Try a different Resolution or crop.`,
        );
    }, "image/png");
  };

  const exportHtml = () => {
    const current = currentFrame();
    if (!current) return;
    const html = asciiHtml(current.frame, current.ink, current.bg);
    download(new Blob([html], { type: "text/html" }), `${baseName(media.name)}_ascii.html`);
  };

  const exportSvg = async () => {
    const current = currentFrame();
    if (!current) return;
    const name = `${baseName(media.name)}_ascii.svg`;
    const { default: fontUrl } =
      await import("@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2?inline");
    const svg = asciiSvg(current.frame, current.ink, current.bg, fontUrl);
    download(new Blob([svg], { type: "image/svg+xml" }), name);
  };

  const copy = () => {
    if (media.status !== "ready") return;
    setNotice(null);
    const text = currentText();
    if (!text) {
      setNotice(NO_OUTPUT);
      return;
    }
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      })
      .catch(() => setNotice("Clipboard access was denied."));
  };

  const crop = cropOf(settings);
  const cropCols = Math.max(
    1,
    grid.cols - Math.round(crop.left * grid.cols) - Math.round(crop.right * grid.cols),
  );
  const cropRows = Math.max(
    1,
    grid.rows - Math.round(crop.top * grid.rows) - Math.round(crop.bottom * grid.rows),
  );
  const gridLabel =
    media.status === "ready"
      ? `${settings.method === "shape" ? "SHAPE" : "RAMP"} ${cropCols}×${cropRows}`
      : "CANVAS2D";

  return (
    <div {...drop} className="flex h-screen w-full overflow-hidden bg-bg font-mono text-ink">
      <InputPanel
        status={media.status}
        fileName={media.name}
        fileMeta={media.meta}
        isVideo={isVideo}
        paused={paused}
        dragOver={dragOver}
        onFile={loadFile}
        onPlayPause={playPause}
      />
      <PreviewStage
        status={media.status}
        gridLabel={gridLabel}
        centerRef={centerRef}
        stageRef={stageRef}
        canvasRef={canvasRef}
        crop={crop}
        zoom={settings.zoom}
        onCropStart={startCrop}
        onCropNudge={(side, delta) => setCrop(side, crop[side] + delta)}
        onResetCrop={() => set({ cropT: 0, cropB: 0, cropL: 0, cropR: 0 })}
        onZoom={(zoom) => set({ zoom })}
      />
      <SettingsPanel
        settings={settings}
        set={set}
        onReset={() => dispatch({ type: "reset" })}
        ready={media.status === "ready"}
        isVideo={isVideo}
        copied={copied}
        progress={progress}
        notice={notice ?? engineError}
        onExport={exportPrimary}
        onExportMp4={exportVideo}
        onExportPng={exportPng}
        onExportHtml={exportHtml}
        onExportSvg={() => {
          exportSvg().catch(reportExportError);
        }}
        onCancelExport={() => {
          cancelRef.current = true;
        }}
        onCopy={copy}
      />
    </div>
  );
}
