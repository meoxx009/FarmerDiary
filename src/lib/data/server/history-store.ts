import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PriceRecord, PriceSeries, PriceSeriesPoint } from "../../types.ts";
import { normalizeArrivalDate, normalizeCommodityToCropId } from "./agmarknet.ts";

interface HistoryStoreFile {
  updatedAt: string;
  records: PriceRecord[];
}

export function getHistoryStorePath(): string {
  const configured = process.env.AGMARKNET_HISTORY_PATH?.trim();
  return path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    configured || path.join("data", "price-history.json")
  );
}

async function readHistoryStore(filePath: string): Promise<HistoryStoreFile> {
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "records" in parsed &&
      Array.isArray((parsed as HistoryStoreFile).records)
    ) {
      return parsed as HistoryStoreFile;
    }
  } catch {
    // file absent or empty
  }
  return { updatedAt: "", records: [] };
}

async function writeHistoryStore(
  filePath: string,
  store: HistoryStoreFile
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(store, null, 2), "utf-8");
}

/**
 * Merges newly fetched/imported daily PriceRecords into the persistent history store,
 * deduplicating cleanly by crop + mandi + date.
 */
export async function appendHistoryRecords(
  incoming: ReadonlyArray<PriceRecord>,
  customPath?: string
): Promise<{ totalStored: number; addedOrUpdated: number; updatedAt: string }> {
  const filePath = customPath ?? getHistoryStorePath();
  const existing = await readHistoryStore(filePath);
  const byKey = new Map<string, PriceRecord>();

  for (const rec of existing.records) {
    byKey.set(`${rec.crop}:${rec.mandi}:${rec.date}`, rec);
  }

  let addedOrUpdated = 0;
  for (const rec of incoming) {
    const clean: PriceRecord = {
      ...rec,
      crop: rec.crop.toLowerCase(),
      mandi: rec.mandi.toLowerCase(),
      demo: false,
    };
    byKey.set(`${clean.crop}:${clean.mandi}:${clean.date}`, clean);
    addedOrUpdated += 1;
  }

  const merged = Array.from(byKey.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const updatedAt = new Date().toISOString();
  await writeHistoryStore(filePath, { updatedAt, records: merged });

  return {
    totalStored: merged.length,
    addedOrUpdated,
    updatedAt,
  };
}

/**
 * Parses official portal CSV exports cleanly into normalized PriceRecords.
 * Expected header aliases: commodity/crop, market/mandi, variety, arrival_date/date, min_price/min, max_price/max, modal_price/modal.
 */
export function parseOfficialHistoryCsv(
  csvText: string,
  sourceName = "Agmarknet / Portal CSV",
  unitsConfirmed = process.env.DATA_GOV_UNITS_CONFIRMED === "true"
): ReadonlyArray<PriceRecord> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        out.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (names: string[]) =>
    headers.findIndex((h) => names.some((n) => h === n || h.includes(n)));

  const cropCol = idx(["commodity", "crop"]);
  const mandiCol = idx(["market", "mandi", "district"]);
  const varietyCol = idx(["variety"]);
  const dateCol = idx(["arrival_date", "date"]);
  const minCol = idx(["min_price", "min"]);
  const maxCol = idx(["max_price", "max"]);
  const modalCol = idx(["modal_price", "modal"]);

  if (cropCol < 0 || mandiCol < 0 || dateCol < 0 || modalCol < 0) {
    return [];
  }

  const fetchedAt = new Date().toISOString();
  const sourceLabel = unitsConfirmed
    ? sourceName
    : `${sourceName} (unit unconfirmed — verify dataset)`;

  const results: PriceRecord[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const cropRaw = cols[cropCol] ?? "";
    const mandiRaw = cols[mandiCol] ?? "";
    const dateRaw = cols[dateCol] ?? "";
    const modal = Number(cols[modalCol]);
    if (!cropRaw || !mandiRaw || !Number.isFinite(modal) || modal <= 0) {
      continue;
    }
    const minNum = minCol >= 0 ? Number(cols[minCol]) : NaN;
    const maxNum = maxCol >= 0 ? Number(cols[maxCol]) : NaN;

    results.push({
      crop: normalizeCommodityToCropId(cropRaw),
      mandi: mandiRaw.toLowerCase(),
      variety: (varietyCol >= 0 ? cols[varietyCol] : "") || "Standard",
      date: normalizeArrivalDate(dateRaw),
      min: Number.isFinite(minNum) && minNum > 0 ? Math.round(minNum) : Math.round(modal),
      max: Number.isFinite(maxNum) && maxNum > 0 ? Math.round(maxNum) : Math.round(modal),
      modal: Math.round(modal),
      unit: "INR/quintal",
      source: sourceLabel,
      fetchedAt,
      demo: false,
    });
  }

  return results;
}

/**
 * Reads stored daily records over the requested month window, preserving missing dates
 * as explicit null gaps (never interpolated) and tagging "History: N days available".
 */
export async function getStoredPriceHistory(
  crop: string,
  mandi: string,
  months: number,
  customPath?: string
): Promise<PriceSeries | null> {
  const filePath = customPath ?? getHistoryStorePath();
  const store = await readHistoryStore(filePath);
  const cropNorm = crop.trim().toLowerCase();
  const mandiNorm = mandi.trim().toLowerCase();

  const matching = store.records
    .filter(
      (r) =>
        r.crop.toLowerCase() === cropNorm &&
        (r.mandi.toLowerCase() === mandiNorm ||
          r.mandi.toLowerCase().includes(mandiNorm))
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  if (matching.length === 0) {
    return null;
  }

  const maxDate = matching[matching.length - 1].date;
  const totalDays = Math.max(7, Math.round(months * 30));
  const startDt = new Date(`${maxDate}T00:00:00Z`);
  startDt.setUTCDate(startDt.getUTCDate() - (totalDays - 1));

  const mapByDate = new Map<string, PriceRecord>();
  for (const r of matching) {
    mapByDate.set(r.date, r);
  }

  const points: PriceSeriesPoint[] = [];
  let availableDays = 0;

  for (let offset = 0; offset < totalDays; offset += 1) {
    const dt = new Date(startDt);
    dt.setUTCDate(startDt.getUTCDate() + offset);
    const iso = dt.toISOString().slice(0, 10);
    const rec = mapByDate.get(iso);
    if (rec) {
      points.push({
        date: iso,
        min: rec.min,
        max: rec.max,
        modal: rec.modal,
      });
      availableDays += 1;
    } else {
      points.push({ date: iso, min: null, max: null, modal: null });
    }
  }

  const latestRec = matching[matching.length - 1];
  const baseSource = latestRec.source.replace(/\s*\(History:.*?\)$/, "");

  return {
    crop: cropNorm,
    mandi: mandiNorm,
    variety: latestRec.variety,
    unit: "INR/quintal",
    points,
    availableDays,
    source: `${baseSource} (History: ${availableDays} days available)`,
    fetchedAt: latestRec.fetchedAt || store.updatedAt,
    demo: false,
  };
}

export async function inspectHistoryHealth(customPath?: string): Promise<{
  totalRecords: number;
  distinctDays: number;
  updatedAt: string | null;
}> {
  const filePath = customPath ?? getHistoryStorePath();
  const store = await readHistoryStore(filePath);
  const dates = new Set(store.records.map((r) => r.date));
  return {
    totalRecords: store.records.length,
    distinctDays: dates.size,
    updatedAt: store.updatedAt || null,
  };
}
