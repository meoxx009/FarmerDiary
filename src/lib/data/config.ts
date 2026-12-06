import type { DataMode } from "@/lib/types";

export function getDataMode(override?: DataMode): DataMode {
  if (override) return override;
  if (typeof process !== "undefined") {
    if (
      process.env?.DATA_MODE === "live" ||
      process.env?.NEXT_PUBLIC_DATA_MODE === "live"
    ) {
      return "live";
    }
  }
  return "demo";
}
