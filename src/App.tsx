import {
  type DragEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { capture } from "./capture";
import { InputPanel } from "./components/InputPanel";
import { type Crop, type CropSide, PreviewStage } from "./components/PreviewStage";
import { type ExportProgress, SettingsPanel } from "./components/SettingsPanel";
import { cropText } from "./engine/engine";
import { MAX_EXPORT_FRAMES, frameIndex, frameTime, planExport } from "./exportPlan";
import {
  engineReady,
  exportStill,
  renderFrame,
  setSource,
  startVideoExport,
  type VideoExport,
} from "./frameClient";
import {
  type Look,
  messageOf,
  NO_OUTPUT,
  type RenderedFrame,
  type StillFormat,
  type VideoJob,
} from "./frameProtocol";
import { latestOnly } from "./latestOnly";
import type { Status } from "./status";
import {
  DEFAULTS,
  type Settings,
  engineSettings,
  inkColor,
  renderKey,
  settingsReducer,
} from "./settings";

interface Media {
  status: Status;
  type: "image" | "video" | null;
  name: string;
  meta: string;
  error: string | null;
}

const NO_MEDIA: Media = { status: "standby", type: null, name: "", meta: "", error: null };

const CROP_KEY = { top: "cropT", bottom: "cropB", left: "cropL", right: "cropR" } as const;
const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" } as const;
const COPIED = "Copied to clipboard";
const SEEK_FAILED =
  "The video could not be read during the export. Load the file again, then retry the export.";

function cropOf(s: Settings): Crop {
  return { top: s.cropT, bottom: s.cropB, left: s.cropL, right: s.cropR };
}

function lookOf(s: Settings): Look {
  return { settings: engineSettings(s), ink: inkColor(s), bg: s.bgColor };
}

function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)}\u00A0KB`;
  return `${(b / 1048576).toFixed(1)}\u00A0MB`;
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
      reject(new Error(SEEK_FAILED));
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
      reject(new Error(SEEK_FAILED));
    };
    v.addEventListener("seeked", onSeeked);
    v.addEventListener("error", onError);
    v.currentTime = t;
  });
}

export default function App() {
  const [settings, dispatch] = useReducer(settingsReducer, DEFAULTS);
  const [media, setMedia] = useState(NO_MEDIA);
  const [paused, setPaused] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [grid, setGrid] = useState({ cols: 0, rows: 0 });

  const settingsRef = useRef(settings);
  const sourceRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  const fileRef = useRef<File | null>(null);
  const urlRef = useRef<string | null>(null);
  const lastRef = useRef<Omit<RenderedFrame, "bitmap"> | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const centerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<VideoExport | null>(null);
  const exportTriggerRef = useRef<Element | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [beforeReset, setBeforeReset] = useState<Settings | null>(null);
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

  const renderLatest = useCallback(async () => {
    const src = sourceRef.current;
    if (!src) return;
    const input = src instanceof HTMLVideoElement ? capture(src) : null;
    const out = await renderFrame(lookOf(settingsRef.current), input);
    const cv = canvasRef.current;
    if (!out || !cv || sourceRef.current !== src) {
      out?.bitmap.close();
      return;
    }
    const { bitmap, text, cols, rows } = out;
    lastRef.current = { text, cols, rows };
    if (cv.width !== bitmap.width) cv.width = bitmap.width;
    if (cv.height !== bitmap.height) cv.height = bitmap.height;
    cv.getContext("bitmaprenderer")?.transferFromImageBitmap(bitmap);
    layout();
    setGrid((g) => (g.cols === cols && g.rows === rows ? g : { cols, rows }));
  }, [layout]);
  const [schedule] = useState(latestOnly);
  const render = useCallback(() => schedule(renderLatest), [schedule, renderLatest]);

  const currentText = (): string =>
    lastRef.current ? cropText(lastRef.current, cropOf(settingsRef.current)) : "";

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
    engineReady()
      .then(render)
      .catch((e) => {
        console.error(e);
        setEngineError(messageOf(e));
      });
  }, [render]);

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

  useEffect(() => {
    if (!exporting) return;
    return () => {
      const trigger = exportTriggerRef.current;
      if (document.activeElement !== document.body || !(trigger instanceof HTMLElement)) return;
      trigger.focus({ preventScroll: true });
      if (trigger.matches(":focus-visible")) trigger.scrollIntoView({ block: "nearest" });
    };
  }, [exporting]);

  const announce = (message: string) => {
    setAnnouncement(message);
    setTimeout(() => setAnnouncement((current) => (current === message ? "" : current)), 1400);
  };

  const save = (blob: Blob, name: string) => {
    download(blob, name);
    announce(`Exported ${name}`);
  };

  const loadFile = (file: File) => {
    if (exporting) return;
    setNotice(null);
    set({ cropT: 0, cropB: 0, cropL: 0, cropR: 0 });
    if (sourceRef.current instanceof HTMLVideoElement) sourceRef.current.pause();
    sourceRef.current = null;
    lastRef.current = null;
    canvasRef.current?.getContext("bitmaprenderer")?.transferFromImageBitmap(null);
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(file);
    urlRef.current = url;
    setSource(null).catch(console.error);
    fileRef.current = file;
    setMedia({ ...NO_MEDIA, status: "loading" });

    const fail = () => {
      if (urlRef.current !== url) return;
      setMedia({
        ...NO_MEDIA,
        error: `Could not open ${file.name}. Use an image or video your browser can play.`,
      });
    };

    if (file.type.startsWith("video")) {
      const v = document.createElement("video");
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.crossOrigin = "anonymous";
      v.onloadeddata = () => {
        if (urlRef.current !== url) return;
        if (!v.videoWidth) {
          fail();
          return;
        }
        sourceRef.current = v;
        const length = Number.isFinite(v.duration) ? ` · ${fmtTime(v.duration)}` : "";
        const startPaused = matchMedia("(prefers-reduced-motion: reduce)").matches;
        setPaused(startPaused);
        setMedia({
          ...NO_MEDIA,
          status: "ready",
          type: "video",
          name: file.name,
          meta: `${v.videoWidth} × ${v.videoHeight}${length} · VIDEO · ${fmtBytes(file.size)}`,
        });
        if (!startPaused) v.play().catch(() => setPaused(true));
      };
      v.onerror = fail;
      v.src = url;
    } else {
      const img = new Image();
      img.onload = () => {
        if (urlRef.current !== url) return;
        try {
          setSource(capture(img)).catch(console.error);
        } catch {
          fail();
          return;
        }
        sourceRef.current = img;
        setMedia({
          ...NO_MEDIA,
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

  const reportExportError = (e: unknown) => setNotice(messageOf(e));

  const exportVideo = async (
    v: HTMLVideoElement,
    file: File,
    format: VideoJob["format"],
    maxFrames: number,
  ) => {
    const s = settingsRef.current;
    const { fps, total } = planExport(v.duration, s.fps, maxFrames);
    const times = Array.from({ length: total }, (_, i) => frameTime(i, fps, v.duration));
    const seek = async (time: number) => {
      await seekTo(v, time);
      return capture(v);
    };
    const wasPaused = paused;
    v.pause();
    const resumeAt = v.currentTime;
    setPaused(true);
    setProgress({ done: 0, total, fps });
    try {
      exportRef.current = startVideoExport(
        { format, file, times, fps, look: lookOf(s), crop: cropOf(s) },
        seek,
        (done) => setProgress({ done, total, fps }),
      );
      const blob = await exportRef.current.finished;
      if (blob) save(blob, `${baseName(media.name)}_ascii.${format}`);
      else announce("Export cancelled");
    } finally {
      exportRef.current = null;
      setProgress(null);
      if (v.currentTime !== resumeAt) {
        v.addEventListener("seeked", render, { once: true });
        v.currentTime = resumeAt;
      }
      if (!wasPaused) {
        void v.play();
        setPaused(false);
      }
    }
  };

  const startExport = (format: VideoJob["format"], maxFrames: number) => {
    const src = sourceRef.current;
    const file = fileRef.current;
    if (media.status !== "ready" || exporting || !file || !(src instanceof HTMLVideoElement))
      return;
    setNotice(null);
    exportTriggerRef.current = document.activeElement;
    exportVideo(src, file, format, maxFrames).catch(reportExportError);
  };

  const exportPrimary = () => {
    if (isVideo) {
      startExport("zip", MAX_EXPORT_FRAMES);
      return;
    }
    if (media.status !== "ready") return;
    setNotice(null);
    const text = currentText();
    if (text) save(new Blob([text], { type: "text/plain" }), `${baseName(media.name)}.txt`);
    else setNotice(NO_OUTPUT);
  };

  const exportCurrent = (format: StillFormat) => {
    if (media.status !== "ready" || exporting) return;
    setNotice(null);
    exportStill(format, cropOf(settingsRef.current))
      .then((blob) => save(blob, `${baseName(media.name)}_ascii.${format}`))
      .catch(reportExportError);
  };

  const copy = async () => {
    if (media.status !== "ready") return;
    setNotice(null);
    const text = currentText();
    if (!text) {
      setNotice(NO_OUTPUT);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      announce(COPIED);
    } catch {
      setNotice("Could not copy. Allow clipboard access for this site, or use an export instead.");
    }
  };

  const resetSettings = () => {
    setBeforeReset(settings);
    dispatch({ type: "reset" });
  };
  const undoReset = beforeReset && settings === DEFAULTS ? () => set(beforeReset) : null;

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
    <div
      {...drop}
      className="flex h-screen w-full overflow-hidden bg-bg font-mono text-ink max-[56.25rem]:h-auto max-[56.25rem]:flex-col max-[56.25rem]:overflow-visible"
    >
      <InputPanel
        status={media.status}
        fileName={media.name}
        fileMeta={media.meta}
        error={media.error}
        crop={crop}
        isVideo={isVideo}
        paused={paused}
        exporting={exporting}
        dragOver={dragOver}
        onFile={loadFile}
        onPlayPause={playPause}
        onCrop={setCrop}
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
        onResetCrop={() => set({ cropT: 0, cropB: 0, cropL: 0, cropR: 0 })}
        onZoom={(zoom) => set({ zoom })}
      />
      <SettingsPanel
        settings={settings}
        set={set}
        onReset={resetSettings}
        onUndoReset={undoReset}
        ready={media.status === "ready"}
        isVideo={isVideo}
        copied={announcement === COPIED}
        progress={progress}
        notice={notice ?? engineError}
        onExport={exportPrimary}
        onExportMp4={() => startExport("mp4", Infinity)}
        onExportPng={() => exportCurrent("png")}
        onExportHtml={() => exportCurrent("html")}
        onExportSvg={() => exportCurrent("svg")}
        onCancelExport={() => exportRef.current?.cancel()}
        onCopy={copy}
      />
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
