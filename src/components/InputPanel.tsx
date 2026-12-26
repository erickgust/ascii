import { useRef } from "react";
import { STATUS_STYLE, type Status } from "../status";
import { controlSurface, Icon, SliderRow } from "./controls";
import type { Crop, CropSide } from "./PreviewStage";

const CROP_SLIDERS: { side: CropSide; label: string }[] = [
  { side: "top", label: "Crop Top" },
  { side: "bottom", label: "Crop Bottom" },
  { side: "left", label: "Crop Left" },
  { side: "right", label: "Crop Right" },
];

export function InputPanel({
  status,
  fileName,
  fileMeta,
  error,
  crop,
  isVideo,
  paused,
  exporting,
  dragOver,
  onFile,
  onPlayPause,
  onCrop,
}: {
  status: Status;
  fileName: string;
  fileMeta: string;
  error: string | null;
  crop: Crop;
  isVideo: boolean;
  paused: boolean;
  exporting: boolean;
  dragOver: boolean;
  onFile: (file: File) => void;
  onPlayPause: () => void;
  onCrop: (side: CropSide, fraction: number) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const st = STATUS_STYLE[status];

  return (
    <aside className="flex w-72 shrink-0 flex-col overflow-y-auto border-r border-hairline bg-panel max-[900px]:w-full">
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          if (f) onFile(f);
          e.currentTarget.value = "";
        }}
      />

      <div className="flex items-baseline justify-between border-b border-hairline px-5 pt-[18px] pb-4">
        <h1 className="text-sm font-bold tracking-[0.04em] text-ink">
          ASCII<span className="text-accent-slash">//</span>GEN
        </h1>
        <span className="text-[9px] tracking-[0.18em] text-muted-1">BLUEPRINT</span>
      </div>

      <div className="px-5 pt-[18px] pb-5">
        <div className="mb-3.5 flex items-center justify-between">
          <span className="text-[11px] tracking-[0.18em] text-muted-1 uppercase">— Input</span>
          <span
            role="status"
            className="text-[10px] tracking-[0.1em] uppercase"
            style={{ color: st.color }}
          >
            {st.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={exporting}
          className={`block w-full cursor-pointer border border-dashed px-4 py-[26px] text-center transition-all duration-[120ms] select-none focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 ${
            dragOver ? "border-accent bg-white/10" : "border-white/28 bg-white/5"
          }`}
        >
          <span className="block text-[11.5px] leading-[1.7] tracking-[0.03em] text-ink-4">
            Drop file or click to browse
          </span>
          <span className="mt-1.5 block text-[10px] tracking-[0.12em] text-ink-4">
            PNG · JPG · GIF · MP4 · WEBM
          </span>
        </button>

        {error && (
          <p
            role="alert"
            className="mt-3.5 text-[10px] leading-[1.6] tracking-[0.05em] wrap-anywhere text-amber"
          >
            {error}
          </p>
        )}

        {status === "ready" && (
          <div className="mt-4 border border-hairline bg-white/5">
            <div className="flex items-center gap-[9px] border-b border-divider px-[13px] py-[11px]">
              <span className="size-1.5 shrink-0 bg-accent-slash" />
              <span className="min-w-0 text-[11px] wrap-anywhere text-ink-3">{fileName}</span>
            </div>
            <div className="px-[13px] py-2.5 text-[10px] tracking-[0.06em] text-muted-1">
              {fileMeta}
            </div>
            {isVideo && (
              <div className="px-[13px] pb-3">
                <button
                  type="button"
                  onClick={onPlayPause}
                  disabled={exporting}
                  className={`flex w-full cursor-pointer items-center justify-center gap-2 ${controlSurface} p-[9px] text-[10.5px] tracking-[0.14em] text-ink-3 uppercase disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <Icon name={paused ? "play" : "pause"} />
                  {paused ? "Play" : "Pause"}
                </button>
              </div>
            )}
          </div>
        )}

        {status === "ready" && (
          <div className="mt-4">
            {CROP_SLIDERS.map(({ side, label }) => (
              <SliderRow
                key={side}
                label={label}
                value={Math.round(crop[side] * 100)}
                display={`${Math.round(crop[side] * 100)}%`}
                min={0}
                max={95}
                step={1}
                onChange={(percent) => onCrop(side, percent / 100)}
              />
            ))}
          </div>
        )}
      </div>

      <div className="mt-auto flex gap-[18px] border-t border-hairline px-5 py-3.5 text-[10px] tracking-[0.08em]">
        <span className="text-muted-1">CANVAS2D</span>
        <span className="text-muted-1">·</span>
        <span className="text-muted-1">LOCAL</span>
      </div>
    </aside>
  );
}
