import type { PointerEvent, RefObject } from "react";
import { STATUS_STYLE, type Status } from "../status";

export type CropSide = "top" | "bottom" | "left" | "right";

export interface Crop {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const pct = (f: number) => `${(f * 100).toFixed(3)}%`;

const toolbarButton = "cursor-pointer text-[11px] tracking-[0.1em] uppercase";

function CropHandle({
  side,
  crop,
  onDragStart,
}: {
  side: CropSide;
  crop: Crop;
  onDragStart: (side: CropSide, e: PointerEvent) => void;
}) {
  const vertical = side === "left" || side === "right";
  const position = {
    top: { top: pct(crop.top), left: 0, right: 0, transform: "translateY(-50%)" },
    bottom: { bottom: pct(crop.bottom), left: 0, right: 0, transform: "translateY(50%)" },
    left: { left: pct(crop.left), top: 0, bottom: 0, transform: "translateX(-50%)" },
    right: { right: pct(crop.right), top: 0, bottom: 0, transform: "translateX(50%)" },
  }[side];

  return (
    <div
      aria-hidden="true"
      onPointerDown={(e) => onDragStart(side, e)}
      style={position}
      className={`pointer-events-auto absolute flex touch-none items-center justify-center max-[900px]:hidden ${
        vertical ? "w-5 cursor-ew-resize" : "h-5 cursor-ns-resize"
      }`}
    >
      <span
        className={`block border border-transparent bg-accent shadow-[0_1px_5px_rgb(0_0_0/0.6)] ${
          vertical ? "h-[46px] w-[5px]" : "h-[5px] w-[46px]"
        }`}
      />
    </div>
  );
}

export function PreviewStage({
  status,
  gridLabel,
  centerRef,
  stageRef,
  canvasRef,
  crop,
  zoom,
  onCropStart,
  onResetCrop,
  onZoom,
}: {
  status: Status;
  gridLabel: string;
  centerRef: RefObject<HTMLElement | null>;
  stageRef: RefObject<HTMLDivElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  crop: Crop;
  zoom: number;
  onCropStart: (side: CropSide, e: PointerEvent) => void;
  onResetCrop: () => void;
  onZoom: (zoom: number) => void;
}) {
  const ready = status === "ready";
  const cropActive = crop.top + crop.bottom + crop.left + crop.right > 0.0005;

  return (
    <main
      ref={centerRef}
      className="blueprint-grid relative flex flex-1 items-center justify-center overflow-hidden max-[900px]:h-[60svh] max-[900px]:min-h-96 max-[900px]:flex-none"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[3] flex items-center gap-[9px] px-[18px] py-[13px]">
        <span className="size-[7px]" style={{ background: STATUS_STYLE[status].color }} />
        <span className="text-[11px] tracking-[0.16em] text-ink-2">ASCII</span>
        <span className="text-[10px] tracking-[0.1em] text-ink-4">[{gridLabel}]</span>
      </div>

      <div ref={stageRef} className="relative inline-block text-[0px] leading-none">
        <canvas
          ref={canvasRef}
          aria-label="ASCII preview"
          className="block bg-transparent outline -outline-offset-1 outline-white/10"
        />
        {ready && (
          <div className="pointer-events-none absolute inset-0 z-[2]">
            <div
              className="absolute inset-x-0 top-0 bg-crop-mask"
              style={{ height: pct(crop.top) }}
            />
            <div
              className="absolute inset-x-0 bottom-0 bg-crop-mask"
              style={{ height: pct(crop.bottom) }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-crop-mask"
              style={{ width: pct(crop.left) }}
            />
            <div
              className="absolute inset-y-0 right-0 bg-crop-mask"
              style={{ width: pct(crop.right) }}
            />
            <div
              className="absolute border border-dashed border-[rgb(124_212_255/0.85)] shadow-[0_0_0_1px_rgb(0_0_0/0.3)]"
              style={{
                top: pct(crop.top),
                bottom: pct(crop.bottom),
                left: pct(crop.left),
                right: pct(crop.right),
              }}
            />
            {(["top", "bottom", "left", "right"] as const).map((side) => (
              <CropHandle key={side} side={side} crop={crop} onDragStart={onCropStart} />
            ))}
          </div>
        )}
      </div>

      {status === "standby" && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-[7px]">
          <div className="text-[13px] tracking-[0.1em] text-ink-2">Awaiting input</div>
          <div className="text-[11px] tracking-[0.06em] text-ink-4">
            Drop a file or select a source
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 z-[3] flex flex-wrap items-center justify-end gap-3.5 px-[18px] py-3">
        {cropActive && (
          <>
            <button type="button" onClick={onResetCrop} className={`${toolbarButton} text-accent`}>
              Reset Crop
            </button>
            <span aria-hidden="true" className="text-white/22">
              |
            </span>
          </>
        )}
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => onZoom(Math.max(25, zoom - 25))}
          className="cursor-pointer px-1 py-0.5 text-[15px] leading-none text-ink-4"
        >
          −
        </button>
        <span className="min-w-[42px] text-center text-[11px] tracking-[0.06em] text-ink-2">
          {zoom}%
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => onZoom(Math.min(400, zoom + 25))}
          className="cursor-pointer px-1 py-0.5 text-[15px] leading-none text-ink-4"
        >
          +
        </button>
        <span aria-hidden="true" className="text-white/22">
          |
        </span>
        <button type="button" onClick={() => onZoom(100)} className={`${toolbarButton} text-ink-4`}>
          Reset Zoom
        </button>
      </div>
    </main>
  );
}
