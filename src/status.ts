export type Status = "standby" | "loading" | "ready";

export const STATUS_STYLE: Record<Status, { label: string; color: string }> = {
  standby: { label: "STANDBY", color: "#5b82ad" },
  loading: { label: "LOADING", color: "#ffd27a" },
  ready: { label: "READY", color: "#7cd4ff" },
};
