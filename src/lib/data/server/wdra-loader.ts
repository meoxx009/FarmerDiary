import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Warehouse } from "../../types.ts";
import type { WarehouseFilters } from "../warehouses.ts";

export function getWdraCsvPath(): string {
  const configured = process.env.WDRA_CSV_PATH?.trim();
  return path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    configured || path.join("data", "wdra-warehouses.csv")
  );
}

/**
 * Parses an official WDRA warehouse directory CSV into typed Warehouse items (`demo: false`).
 */
export function parseWdraCsv(
  csvText: string,
  fetchedAt = new Date().toISOString()
): ReadonlyArray<Warehouse> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = (aliases: string[]) =>
    headers.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

  const nameCol = idx(["name", "warehouse"]);
  const districtCol = idx(["district"]);
  const stateCol = idx(["state"]);
  const typeCol = idx(["type", "storage_type"]);
  const capCol = idx(["capacity"]);
  const tonCol = idx(["price_per_ton", "priceperton", "rate_ton"]);
  const monthCol = idx(["price_per_month", "pricepermonth", "monthly"]);
  const yearCol = idx(["price_per_year", "priceperyear", "yearly"]);
  const wdraCol = idx(["wdra", "registered"]);
  const phoneCol = idx(["phone", "contact"]);
  const sourceCol = idx(["source"]);

  if (nameCol < 0 || districtCol < 0) return [];

  const out: Warehouse[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(",").map((c) => c.trim());
    const name = cols[nameCol] ?? "";
    const district = (cols[districtCol] ?? "").toLowerCase();
    if (!name || !district) continue;

    const capacity = Number(capCol >= 0 ? cols[capCol] : 0) || 0;
    const pricePerTon = Number(tonCol >= 0 ? cols[tonCol] : 0) || 0;
    const pricePerMonth =
      Number(monthCol >= 0 ? cols[monthCol] : 0) || pricePerTon;
    const pricePerYear =
      Number(yearCol >= 0 ? cols[yearCol] : 0) || pricePerMonth * 11;

    const typeRaw = (typeCol >= 0 ? cols[typeCol] : "dry").toLowerCase();
    const type: "cold" | "dry" = typeRaw.includes("cold") ? "cold" : "dry";

    const wdraRaw = (wdraCol >= 0 ? cols[wdraCol] : "true").toLowerCase();
    const wdraRegistered =
      wdraRaw === "true" || wdraRaw === "yes" || wdraRaw === "1";

    out.push({
      id: `wdra-csv-${i}`,
      name,
      district,
      state: (stateCol >= 0 ? cols[stateCol] : "mp").toLowerCase() || "mp",
      type,
      capacity,
      pricePerTon,
      pricePerMonth,
      pricePerYear,
      wdraRegistered,
      contactPhone: phoneCol >= 0 && cols[phoneCol] ? cols[phoneCol] : undefined,
      source:
        (sourceCol >= 0 && cols[sourceCol]) || "WDRA Official CSV",
      fetchedAt,
      demo: false,
    });
  }

  return out;
}

/**
 * Loads official WDRA warehouses from CSV when present and non-empty;
 * returns an empty list with sourceMode "empty" when missing or empty (no fake rows).
 */
export async function loadWarehousesServer(
  filters: WarehouseFilters = {},
  customCsvPath?: string
): Promise<{
  items: ReadonlyArray<Warehouse>;
  sourceMode: "live_csv" | "empty";
  lastLoadedAt: string | null;
}> {
  const csvPath = customCsvPath ?? getWdraCsvPath();
  let items: ReadonlyArray<Warehouse> = [];
  let sourceMode: "live_csv" | "empty" = "empty";
  let lastLoadedAt: string | null = null;

  try {
    const csvText = await readFile(/*turbopackIgnore: true*/ csvPath, "utf-8");
    const loadedAt = new Date().toISOString();
    const parsed = parseWdraCsv(csvText, loadedAt);
    if (parsed.length > 0) {
      items = parsed;
      sourceMode = "live_csv";
      lastLoadedAt = loadedAt;
    }
  } catch {
    // Official CSV absent or unreadable — return honest empty state (no fake rows)
  }

  const filtered = items.filter((w) => {
    if (filters.state && w.state.toLowerCase() !== filters.state.toLowerCase()) {
      return false;
    }
    if (
      filters.district &&
      w.district.toLowerCase() !== filters.district.toLowerCase()
    ) {
      return false;
    }
    if (filters.type && w.type !== filters.type) {
      return false;
    }
    if (filters.wdraOnly && !w.wdraRegistered) {
      return false;
    }
    return true;
  });

  return {
    items: filtered,
    sourceMode,
    lastLoadedAt,
  };
}
