import { useRef } from "react";
import { STATUS_STYLE, type Status } from "../status";
import { controlSurface, Icon } from "./controls";

export function InputPanel({
  status,
  fileName,
  fileMeta,
  isVideo,
  paused,
  exporting,
  dragOver,
  onFile,
  onPlayPause,
}: {
  status: Status;
  fileName: string;
  fileMeta: string;
  isVideo: boolean;
  paused: boolean;
  exporting: boolean;
  dragOver: boolean;
  onFile: (file: File) => void;
  onPlayPause: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const st = STATUS_STYLE[status];

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-hairline bg-panel">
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
        <span className="text-[9px] tracking-[0.18em] text-muted-5">BLUEPRINT</span>
      </div>

      <div className="px-5 pt-[18px] pb-5">
        <div className="mb-3.5 flex items-center justify-between">
          <span className="text-[11px] tracking-[0.18em] text-muted-4 uppercase">— Input</span>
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
          <span className="mt-1.5 block text-[10px] tracking-[0.12em] text-muted-5">
            PNG · JPG · GIF · MP4 · WEBM
          </span>
        </button>

        {status === "ready" && (
          <div className="mt-4 border border-hairline bg-white/5">
            <div className="flex items-center gap-[9px] border-b border-divider px-[13px] py-[11px]">
              <span className="size-1.5 shrink-0 bg-accent-slash" />
              <span className="truncate text-[11px] text-ink-3">{fileName}</span>
            </div>
            <div className="px-[13px] py-2.5 text-[10px] tracking-[0.06em] text-muted-4">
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
      </div>

      <div className="mt-auto flex gap-[18px] border-t border-hairline px-5 py-3.5 text-[10px] tracking-[0.08em]">
        <span className="text-muted-5">CANVAS2D</span>
        <span className="text-muted-8">·</span>
        <span className="text-muted-5">LOCAL</span>
      </div>
    </aside>
  );
}
