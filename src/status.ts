export type Status = "standby" | "loading" | "ready";

export const STATUS_STYLE: Record<Status, { label: string; color: string }> = {
  standby: { label: "STANDBY", color: "var(--color-muted-1)" },
  loading: { label: "LOADING", color: "var(--color-amber)" },
  ready: { label: "READY", color: "var(--color-accent)" },
};
