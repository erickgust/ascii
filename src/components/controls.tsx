import { Select } from "@base-ui/react/select";
import { Slider } from "@base-ui/react/slider";
import { Toggle } from "@base-ui/react/toggle";
import { type ReactNode, type TouchEvent, useRef } from "react";

const rowLabel = "text-[11px] text-muted-1";
export const controlSurface = "border border-white/22 bg-white/6";
const focusRing =
  "focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent";

const ICONS = {
  play: "M4 2v8l6-4Z",
  pause: "M3 2h2v8H3ZM7 2h2v8H7Z",
  expand: "M3 4.5h6l-3 4Z",
  check: "M2.53 5.47 4.75 7.69 9.47 2.97l1.06 1.06-5.78 5.78-3.28-3.28Z",
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" className="size-3 shrink-0">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Section({
  title,
  children,
  last = false,
}: {
  title: string;
  children: ReactNode;
  last?: boolean;
}) {
  return (
    <section className={last ? "px-5 pt-4 pb-[26px]" : "border-b border-divider px-5 py-4"}>
      <h2
        className={`text-[10px] tracking-[0.18em] text-muted-1 uppercase ${last ? "mb-3" : "mb-1.5"}`}
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

const stopBaseUiTouchTracking = (e: TouchEvent) => e.stopPropagation();

export function SliderRow({
  label,
  value,
  display = String(value),
  min,
  max,
  step,
  onChange,
  className = "py-[7px]",
}: {
  label: string;
  value: number;
  display?: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  className?: string;
}) {
  const valueAtPress = useRef(value);

  return (
    <Slider.Root
      value={value}
      min={min}
      max={max}
      step={step}
      thumbAlignment="edge"
      onValueChange={(v) => onChange(v as number)}
      onTouchStartCapture={stopBaseUiTouchTracking}
      className={`grid grid-cols-[90px_38px_1fr] items-center gap-2.5 ${className}`}
    >
      <Slider.Label className={rowLabel}>{label}</Slider.Label>
      <span className="text-right text-[11px] text-ink-3">{display}</span>
      <Slider.Control
        onPointerDownCapture={() => {
          valueAtPress.current = value;
        }}
        onPointerCancel={() => onChange(valueAtPress.current)}
        className="flex cursor-ew-resize touch-pan-y items-center py-2 select-none"
      >
        <Slider.Track className="h-[2px] w-full bg-white/22 forced-colors:bg-[CanvasText]">
          <Slider.Thumb className="size-[9px] cursor-ew-resize border border-transparent bg-ink has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent" />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

export interface Option<T extends string> {
  value: T;
  label: string;
}

export function SelectRow<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "pt-[9px] pb-[5px]",
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-[90px_1fr] items-center gap-2.5 ${className}`}>
      <Select.Root items={options} value={value} onValueChange={(v) => v !== null && onChange(v)}>
        <Select.Label className={rowLabel}>{label}</Select.Label>
        <Select.Trigger
          className={`relative flex w-full cursor-pointer items-center ${controlSurface} py-[7px] pr-6 pl-2.5 text-left text-[11px] tracking-[0.08em] text-ink-3 ${focusRing}`}
        >
          <Select.Value />
          <Select.Icon className="pointer-events-none absolute top-1/2 right-[7px] -translate-y-1/2 text-muted-1">
            <Icon name="expand" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner className="z-10 outline-none" sideOffset={4}>
            <Select.Popup className="min-w-(--anchor-width) border border-white/22 bg-panel py-1 font-mono text-[11px] tracking-[0.08em] text-ink-3 shadow-[0_6px_18px_rgb(0_0_0/0.35)] outline-none">
              <Select.List className="max-h-(--available-height) overflow-y-auto">
                {options.map((o) => (
                  <Select.Item
                    key={o.value}
                    value={o.value}
                    className="flex cursor-default items-center justify-between gap-2.5 px-2.5 py-1.5 outline-none select-none data-highlighted:bg-white/10 data-selected:text-accent"
                  >
                    <Select.ItemText>{o.label}</Select.ItemText>
                    <Select.ItemIndicator>
                      <Icon name="check" />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

export function ToggleRow({
  label,
  pressed,
  onChange,
}: {
  label: string;
  pressed: boolean;
  onChange: (pressed: boolean) => void;
}) {
  return (
    <div className="grid grid-cols-[90px_1fr] items-center gap-2.5 pt-2.5 pb-[3px]">
      <span className={rowLabel}>{label}</span>
      <Toggle
        aria-label={label}
        pressed={pressed}
        onPressedChange={onChange}
        className={`cursor-pointer justify-self-start ${controlSurface} px-4 py-1.5 text-[10px] tracking-[0.14em] text-muted-1 uppercase data-pressed:border-ink data-pressed:bg-ink data-pressed:text-bg ${focusRing}`}
      >
        {pressed ? "On" : "Off"}
      </Toggle>
    </div>
  );
}

export function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid grid-cols-[90px_1fr] items-center gap-2.5 py-[7px]">
      <span className={rowLabel}>{label}</span>
      <span className="flex items-center gap-[9px]">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.currentTarget.value)}
          className={`h-[22px] w-[26px] ${focusRing}`}
        />
        <span className="text-[11px] tracking-[0.06em] text-muted-1">{value}</span>
      </span>
    </label>
  );
}
