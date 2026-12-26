import { Progress } from "@base-ui/react/progress";
import type { DitherMode } from "../engine/dither";
import type { ToneMode } from "../engine/tone";
import type { CharsetName, Method } from "../engine/types";
import type { ColorMode, Settings } from "../settings";
import {
  ColorRow,
  controlSurface,
  focusRing,
  Icon,
  type Option,
  Section,
  SelectRow,
  SliderRow,
  ToggleRow,
} from "./controls";

const METHODS: Option<Method>[] = [
  { value: "shape", label: "SHAPE · vectors" },
  { value: "lightness", label: "LIGHTNESS · ramp" },
];

const CHARSET_OPTIONS: Option<CharsetName>[] = (
  ["STANDARD", "DETAILED", "BLOCKS", "DOTS", "MINIMAL", "BINARY"] as const
).map((value) => ({ value, label: value }));

const TONES: Option<ToneMode>[] = [
  { value: "none", label: "NONE" },
  { value: "auto-levels", label: "AUTO-LEVELS" },
  { value: "clahe", label: "CLAHE · adaptive" },
];

const DITHERS: Option<DitherMode>[] = [
  { value: "none", label: "NONE" },
  { value: "bayer", label: "BAYER · ordered" },
  { value: "blue-noise", label: "BLUE-NOISE" },
  { value: "atkinson", label: "ATKINSON" },
  { value: "floyd-steinberg", label: "FLOYD–STEINBERG" },
];

const COLOR_MODES: Option<ColorMode>[] = [
  { value: "mono", label: "Blueprint Ink" },
  { value: "original", label: "Original" },
  { value: "cyan", label: "Cyan" },
  { value: "green", label: "Phosphor Green" },
  { value: "amber", label: "Amber" },
];

export interface ExportProgress {
  done: number;
  total: number;
  fps: number;
}

function ExportButton({
  label,
  extension,
  ready,
  primary = false,
  onClick,
}: {
  label: string;
  extension: string;
  ready: boolean;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.repeat) e.preventDefault();
      }}
      disabled={!ready}
      className={`flex w-full cursor-pointer items-center justify-between ${
        primary ? `border border-ink bg-ink text-bg ${focusRing}` : `${controlSurface} text-ink-3`
      } p-[13px] text-xs font-medium tracking-[0.1em] uppercase disabled:cursor-not-allowed disabled:border-white/22 disabled:bg-white/6 disabled:text-muted-6`}
    >
      <span>{label}</span>
      <span>{extension}</span>
    </button>
  );
}

const focusOnMount = (el: HTMLElement | null) => el?.focus();

export function SettingsPanel({
  settings: s,
  set,
  onReset,
  onUndoReset,
  ready,
  isVideo,
  copied,
  progress,
  notice,
  onExport,
  onExportMp4,
  onExportPng,
  onExportHtml,
  onExportSvg,
  onCancelExport,
  onCopy,
}: {
  settings: Settings;
  set: (patch: Partial<Settings>) => void;
  onReset: () => void;
  onUndoReset: (() => void) | null;
  ready: boolean;
  isVideo: boolean;
  copied: boolean;
  progress: ExportProgress | null;
  notice: string | null;
  onExport: () => void;
  onExportMp4: () => void;
  onExportPng: () => void;
  onExportHtml: () => void;
  onExportSvg: () => void;
  onCancelExport: () => void;
  onCopy: () => void;
}) {
  const isShape = s.method === "shape";
  const canExport = ready && !progress;
  const pct = progress?.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <aside className="w-85 shrink-0 scroll-pt-40 overflow-y-auto overscroll-contain border-l border-hairline bg-panel max-[56.25rem]:w-full max-[56.25rem]:overflow-visible">
      <div className="sticky top-0 z-[2] border-b border-hairline bg-panel px-5 pt-[17px] pb-[15px]">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold tracking-[0.05em] text-ink">Settings</span>
          <button
            type="button"
            onClick={(e) => {
              if (e.detail < 2) (onUndoReset ?? onReset)();
            }}
            className={`${controlSurface} cursor-pointer px-2.5 py-1 text-xs tracking-[0.12em] text-muted-1 uppercase`}
          >
            {onUndoReset ? "Undo Reset" : "Reset Settings"}
          </button>
        </div>
        {notice && (
          <p role="alert" className="mt-2.5 text-xs leading-[1.6] tracking-[0.05em] text-amber">
            {notice}
          </p>
        )}
      </div>

      <Section title="ASCII">
        <SliderRow
          label="Resolution"
          value={s.columns}
          min={20}
          max={320}
          step={2}
          onChange={(columns) => set({ columns })}
        />
        <SliderRow
          label="Char Ratio"
          value={s.charRatio}
          display={s.charRatio.toFixed(2)}
          min={0.4}
          max={0.8}
          step={0.01}
          onChange={(charRatio) => set({ charRatio })}
        />
        <SelectRow
          label="Method"
          value={s.method}
          options={METHODS}
          onChange={(method) => set({ method })}
        />
        {!isShape && (
          <SelectRow
            label="Character Set"
            value={s.charset}
            options={CHARSET_OPTIONS}
            onChange={(charset) => set({ charset })}
          />
        )}
      </Section>

      <Section title="Adjustments">
        <SliderRow
          label="Brightness"
          value={s.brightness}
          min={-100}
          max={100}
          step={1}
          onChange={(brightness) => set({ brightness })}
        />
        <SliderRow
          label="Contrast"
          value={s.contrast}
          min={-100}
          max={100}
          step={1}
          onChange={(contrast) => set({ contrast })}
        />
        <SliderRow
          label="Gamma"
          value={s.gamma}
          display={s.gamma.toFixed(2)}
          min={0.2}
          max={3}
          step={0.05}
          onChange={(gamma) => set({ gamma })}
        />
        {isShape && (
          <SliderRow
            label="Edge Contrast"
            value={s.edgeContrast}
            display={s.edgeContrast.toFixed(1)}
            min={1}
            max={6}
            step={0.1}
            onChange={(edgeContrast) => set({ edgeContrast })}
          />
        )}
        <ToggleRow label="Invert" pressed={s.invert} onChange={(invert) => set({ invert })} />
      </Section>

      <Section title="Processing">
        <SelectRow label="Tone" value={s.tone} options={TONES} onChange={(tone) => set({ tone })} />
        {!isShape && (
          <SelectRow
            label="Dither"
            value={s.dither}
            options={DITHERS}
            onChange={(dither) => set({ dither })}
          />
        )}
        <ToggleRow
          label="Edge Glyphs"
          pressed={s.edgeGlyphs}
          onChange={(edgeGlyphs) => set({ edgeGlyphs })}
        />
        {s.edgeGlyphs && (
          <SliderRow
            label="Threshold"
            value={s.edgeThreshold}
            display={s.edgeThreshold.toFixed(2)}
            min={0.05}
            max={0.6}
            step={0.01}
            onChange={(edgeThreshold) => set({ edgeThreshold })}
          />
        )}
      </Section>

      <Section title="Color">
        <SelectRow
          label="Mode"
          value={s.colorMode}
          options={COLOR_MODES}
          onChange={(colorMode) => set({ colorMode })}
          className="py-[7px]"
        />
        {s.colorMode === "mono" && (
          <ColorRow label="Foreground" value={s.fgColor} onChange={(fgColor) => set({ fgColor })} />
        )}
        <ColorRow label="Background" value={s.bgColor} onChange={(bgColor) => set({ bgColor })} />
        {s.colorMode !== "original" && (
          <ToggleRow label="Fade" pressed={s.fade} onChange={(fade) => set({ fade })} />
        )}
      </Section>

      <Section title="Export" last>
        {isVideo && (
          <SliderRow
            label="FPS"
            value={s.fps}
            min={1}
            max={30}
            step={1}
            onChange={(fps) => set({ fps })}
            className="pb-3"
          />
        )}

        <div className="flex flex-col gap-2">
          <ExportButton
            label={isVideo ? "Export ZIP" : "Export Text"}
            extension={isVideo ? ".zip" : ".txt"}
            ready={canExport}
            primary
            onClick={onExport}
          />
          {isVideo && (
            <ExportButton
              label="Export MP4"
              extension=".mp4"
              ready={canExport}
              onClick={onExportMp4}
            />
          )}
          <ExportButton
            label={isVideo ? "Export Frame PNG" : "Export PNG"}
            extension=".png"
            ready={canExport}
            onClick={onExportPng}
          />
          <ExportButton
            label={isVideo ? "Export Frame HTML" : "Export HTML"}
            extension=".html"
            ready={canExport}
            onClick={onExportHtml}
          />
          <ExportButton
            label={isVideo ? "Export Frame SVG" : "Export SVG"}
            extension=".svg"
            ready={canExport}
            onClick={onExportSvg}
          />
        </div>

        <button
          type="button"
          onClick={onCopy}
          disabled={!ready}
          className={`mt-2 flex w-full cursor-pointer items-center justify-center gap-2 ${controlSurface} p-2.5 text-xs tracking-[0.12em] uppercase disabled:cursor-not-allowed ${
            !ready ? "text-muted-6" : copied ? "text-accent" : "text-muted-1"
          }`}
        >
          {copied ? "Copied" : "Copy to Clipboard"}
          {copied && <Icon name="check" />}
        </button>

        {progress && (
          <div className="mt-3.5">
            <Progress.Root
              ref={focusOnMount}
              tabIndex={-1}
              value={pct}
              className={`scroll-mb-20 ${focusRing}`}
            >
              <div className="mb-1.5 flex justify-between text-xs tracking-[0.08em] text-muted-1">
                <Progress.Label>RENDERING FRAMES</Progress.Label>
                <span>{pct}%</span>
              </div>
              <Progress.Track className="h-[3px] bg-white/15">
                <Progress.Indicator className="h-full bg-progress forced-colors:bg-[CanvasText]" />
              </Progress.Track>
              <div className="mt-1.5 text-xs tracking-[0.06em] text-muted-1">
                frame {progress.done} / {progress.total} · {Number(progress.fps.toFixed(1))} fps
              </div>
            </Progress.Root>
            <button
              type="button"
              onClick={onCancelExport}
              className={`mt-2.5 w-full cursor-pointer ${controlSurface} p-2.5 text-xs tracking-[0.12em] text-muted-1 uppercase`}
            >
              Cancel Export
            </button>
          </div>
        )}

        <p className="mt-3.5 text-xs leading-[1.7] tracking-[0.05em] text-muted-1">
          {isVideo
            ? "ZIP exports one .txt per frame, up to 600 frames: longer clips use a lower frame rate. With Fade on, each .txt also lists the fade levels. MP4 exports the whole clip as a silent video. PNG, HTML and SVG save the frame in the preview. HTML keeps the text selectable, and SVG stays sharp at any size."
            : "Text exports the ASCII grid as a single .txt file. PNG saves it as an image with its colors. HTML keeps both the colors and selectable text. SVG stays sharp at any size."}
        </p>
      </Section>
    </aside>
  );
}
