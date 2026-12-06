import syntheticPricesConfig from "@/config/synthetic-prices.json";
import { getToday } from "@/lib/season";
import type { Crop, CropCategory, DataMode, PriceRecord, PriceSeries, PriceSeriesPoint } from "@/lib/types";
import { getDataMode } from "./config";
import { getCropById } from "./crops";
import { getMandis, listAllMandis } from "./mandis";
import { createSeededRng } from "./seed";

const DEMO_SOURCE = "Agmarknet (Demo synthetic dataset)";

interface SyntheticSpec {
  modal: number;
  volatility: number;
  spread: number;
}

function resolveSyntheticSpec(crop: Crop): SyntheticSpec {
  const overrides = syntheticPricesConfig.cropOverrides as Record<
    string,
    SyntheticSpec
  >;
  if (crop.id in overrides) {
    return overrides[crop.id];
  }
  const catDefaults = syntheticPricesConfig.categoryDefaults as Record<
    CropCategory,
    { modalMin: number; modalMax: number; volatility: number; spread: number }
  >;
  const band = catDefaults[crop.category] ?? catDefaults.other;
  const rng = createSeededRng(`base:${crop.id}`);
  const modal = Math.round(
    band.modalMin + rng() * (band.modalMax - band.modalMin)
  );
  return {
    modal,
    volatility: band.volatility,
    spread: band.spread,
  };
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getDayOfWeek(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

function buildDeterministicSeries(
  cropId: string,
  mandiId: string,
  months: number
): PriceSeries | null {
  const crop = getCropById(cropId);
  if (!crop) return null;
  const spec = resolveSyntheticSpec(crop);
  const anchorDate = getToday({ search: "" });
  const demoFetchedAt = `${anchorDate}T09:30:00+05:30`;

  const totalDays = Math.max(7, Math.round(months * 30));
  const rng = createSeededRng(`${crop.id}:${mandiId.toLowerCase()}`);

  // Small mandi offset so different mandis have realistic spreads
  const mandiOffset = Math.round((rng() - 0.45) * spec.modal * 0.06);
  const startPrice = spec.modal + mandiOffset;
  const driftPerDay = (rng() - 0.35) * 0.0008;

  const points: PriceSeriesPoint[] = [];
  let current = startPrice;

  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
    const date = addDaysIso(anchorDate, -offset);
    const dayOfWeek = getDayOfWeek(date);
    const shock = (rng() - 0.5) * 2 * spec.volatility;
    const seasonalWave = Math.sin((totalDays - offset) / 28) * spec.modal * 0.035;
    current = Math.max(400, current * (1 + driftPerDay + shock));

    // Preserve realistic market closed gaps (Sundays + ~4% random holidays, never interpolated)
    const isHoliday = dayOfWeek === 0 || (offset > 1 && rng() < 0.04);
    if (isHoliday) {
      points.push({ date, min: null, max: null, modal: null });
      continue;
    }

    const modal = Math.round(current + seasonalWave);
    const halfSpread = Math.round(spec.spread * (0.75 + rng() * 0.5));
    const min = Math.max(200, modal - halfSpread);
    const max = modal + halfSpread;
    points.push({ date, min, max, modal });
  }

  return {
    crop: crop.id,
    mandi: mandiId.toLowerCase(),
    variety: crop.defaultVariety ?? "Standard",
    unit: "INR/quintal",
    points,
    source: DEMO_SOURCE,
    fetchedAt: demoFetchedAt,
    demo: true,
  };
}

export interface PriceFetchOptions {
  state?: string;
  district?: string;
  signal?: AbortSignal;
  throwOnError?: boolean;
}

export async function getHistory(
  crop: string,
  mandi: string,
  months: number,
  modeOverride?: DataMode,
  options?: PriceFetchOptions
): Promise<PriceSeries | null> {
  if (getDataMode(modeOverride) === "live") {
    if (
      typeof window !== "undefined" &&
      window.location?.origin?.startsWith("http")
    ) {
      try {
        const params = new URLSearchParams({
          type: "history",
          crop,
          mandi,
          months: String(months),
        });
        if (options?.state) params.set("state", options.state);
        if (options?.district) params.set("district", options.district);
        const res = await fetch(`/api/prices?${params.toString()}`, {
          cache: "no-store",
          signal: options?.signal,
        });
        if (!res.ok) {
          if (options?.throwOnError) {
            throw new Error(`Prices history fetch failed (${res.status})`);
          }
          return null;
        }
        const json: unknown = await res.json();
        if (
          typeof json === "object" &&
          json !== null &&
          "series" in json
        ) {
          const payload = json as {
            mode?: string;
            unitsConfirmed?: boolean;
            series: PriceSeries | null;
          };
          if (payload.mode === "live" && payload.unitsConfirmed !== true) {
            return null;
          }
          return payload.series;
        }
      } catch (err) {
        if (options?.throwOnError) throw err;
        return null;
      }
    }
    return null;
  }
  return buildDeterministicSeries(crop, mandi, months);
}

export async function getLatestPrice(
  crop: string,
  mandi: string,
  modeOverride?: DataMode,
  options?: PriceFetchOptions
): Promise<PriceRecord | null> {
  if (getDataMode(modeOverride) === "live") {
    if (
      typeof window !== "undefined" &&
      window.location?.origin?.startsWith("http")
    ) {
      try {
        const params = new URLSearchParams({
          type: "latest",
          crop,
          mandi,
        });
        if (options?.state) params.set("state", options.state);
        if (options?.district) params.set("district", options.district);
        const res = await fetch(`/api/prices?${params.toString()}`, {
          cache: "no-store",
          signal: options?.signal,
        });
        if (!res.ok) {
          if (options?.throwOnError) {
            throw new Error(`Prices latest fetch failed (${res.status})`);
          }
          return null;
        }
        const json: unknown = await res.json();
        if (
          typeof json === "object" &&
          json !== null &&
          "record" in json
        ) {
          const payload = json as {
            ok?: boolean;
            mode?: string;
            unitsConfirmed?: boolean;
            record: PriceRecord | null;
          };
          if (payload.ok === false) {
            if (options?.throwOnError) {
              throw new Error("Prices latest response not ok");
            }
            return null;
          }
          if (payload.mode === "live" && payload.unitsConfirmed !== true) {
            return null;
          }
          return payload.record;
        }
      } catch (err) {
        if (options?.throwOnError) throw err;
        return null;
      }
    }
    return null;
  }
  const series = buildDeterministicSeries(crop, mandi, 1);
  if (!series) return null;

  for (let i = series.points.length - 1; i >= 0; i -= 1) {
    const pt = series.points[i];
    if (pt && pt.modal !== null && pt.min !== null && pt.max !== null) {
      return {
        mandi: series.mandi,
        crop: series.crop,
        variety: series.variety,
        date: pt.date,
        min: pt.min,
        max: pt.max,
        modal: pt.modal,
        unit: "INR/quintal",
        source: series.source,
        fetchedAt: series.fetchedAt,
        demo: true,
      };
    }
  }
  return null;
}

export async function getLatestPricesForCrop(
  crop: string,
  modeOverride?: DataMode,
  options?: PriceFetchOptions
): Promise<ReadonlyArray<PriceRecord>> {
  if (getDataMode(modeOverride) === "live") {
    if (
      typeof window !== "undefined" &&
      window.location?.origin?.startsWith("http")
    ) {
      try {
        const params = new URLSearchParams({
          type: "all",
          crop,
        });
        if (options?.state) params.set("state", options.state);
        if (options?.district) params.set("district", options.district);
        const res = await fetch(`/api/prices?${params.toString()}`, {
          cache: "no-store",
          signal: options?.signal,
        });
        if (!res.ok) {
          if (options?.throwOnError) {
            throw new Error(`Prices all fetch failed (${res.status})`);
          }
          return [];
        }
        const json: unknown = await res.json();
        if (
          typeof json === "object" &&
          json !== null &&
          "records" in json &&
          Array.isArray((json as { records: unknown[] }).records)
        ) {
          const payload = json as {
            ok?: boolean;
            mode?: string;
            unitsConfirmed?: boolean;
            records: ReadonlyArray<PriceRecord>;
          };
          if (payload.ok === false) {
            if (options?.throwOnError) {
              throw new Error("Prices all response not ok");
            }
            return [];
          }
          if (payload.mode === "live" && payload.unitsConfirmed !== true) {
            return [];
          }
          return payload.records;
        }
      } catch (err) {
        if (options?.throwOnError) throw err;
        return [];
      }
    }
    return [];
  }
  const mandis = listAllMandis();
  const results = await Promise.all(
    mandis.map((m) => getLatestPrice(crop, m.id, modeOverride, options))
  );
  return results.filter((r): r is PriceRecord => r !== null);
}

export interface CityMandiPriceRow {
  mandiId: string;
  mandiNameEn: string;
  mandiNameHi: string;
  district: string;
  state: string;
  crop: string;
  min: number;
  max: number;
  modal: number;
  date: string;
  fetchedAt: string;
  source: string;
  demo: boolean;
}

export interface CityMandisPricesResult {
  rows: ReadonlyArray<CityMandiPriceRow>;
  fromCache: boolean;
  demo: boolean;
}

const LIVE_DEFAULT_SOURCE = "Agmarknet / data.gov.in";

function readCachedCityMandis(
  cacheKey: string
): ReadonlyArray<CityMandiPriceRow> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed as ReadonlyArray<CityMandiPriceRow>;
  } catch {
    return null;
  }
}

function writeCachedCityMandis(
  cacheKey: string,
  rows: ReadonlyArray<CityMandiPriceRow>
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(cacheKey, JSON.stringify(rows));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetches latest mandi prices inside one district/city for a given crop,
 * supporting offline localStorage cache fallback and error propagation in live mode.
 */
export async function getCityMandiPrices(
  stateCode: string,
  districtCode: string,
  cropId: string,
  modeOverride?: DataMode
): Promise<CityMandisPricesResult> {
  const mode = getDataMode(modeOverride);
  const normState = stateCode.trim().toLowerCase();
  const normDistrict = districtCode.trim().toLowerCase();
  const normCrop = cropId.trim().toLowerCase();
  const cacheKey = `farmerdiary-city-mandis:${mode}:${normDistrict}:${normCrop}`;

  const isOffline =
    typeof navigator !== "undefined" && navigator.onLine === false;

  if (isOffline) {
    const cached = readCachedCityMandis(cacheKey);
    if (cached && cached.length > 0) {
      return {
        rows: cached,
        fromCache: true,
        demo: mode === "demo" || cached.some((r) => r.demo),
      };
    }
    if (mode === "live") {
      return { rows: [], fromCache: true, demo: false };
    }
  }

  if (mode === "live") {
    if (
      typeof window === "undefined" ||
      !window.location?.origin?.startsWith("http")
    ) {
      return { rows: [], fromCache: false, demo: false };
    }
    const params = new URLSearchParams({
      type: "all",
      crop: normCrop,
    });
    const res = await fetch(`/api/prices?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json: unknown = await res.json();
    const records: ReadonlyArray<PriceRecord> =
      typeof json === "object" &&
      json !== null &&
      "records" in json &&
      Array.isArray((json as { records: unknown[] }).records)
        ? (json as { records: ReadonlyArray<PriceRecord> }).records
        : [];

    const cityMandis = getMandis(normState, normDistrict, "demo");
    const mandiLookup = new Map(cityMandis.map((m) => [m.id.toLowerCase(), m]));

    const rows: CityMandiPriceRow[] = [];
    for (const rec of records) {
      const recMandi = rec.mandi.trim().toLowerCase();
      const matchedMandi = mandiLookup.get(recMandi);
      const matchesDistrictName =
        recMandi === normDistrict || recMandi.includes(normDistrict);
      if (!matchedMandi && !matchesDistrictName) continue;
      rows.push({
        mandiId: matchedMandi?.id ?? recMandi,
        mandiNameEn: matchedMandi?.nameEn ?? rec.mandi,
        mandiNameHi: matchedMandi?.nameHi ?? rec.mandi,
        district: matchedMandi?.district ?? normDistrict,
        state: matchedMandi?.state ?? normState,
        crop: rec.crop,
        min: rec.min,
        max: rec.max,
        modal: rec.modal,
        date: rec.date,
        fetchedAt: rec.fetchedAt,
        source: rec.source || LIVE_DEFAULT_SOURCE,
        demo: Boolean(rec.demo),
      });
    }

    if (rows.length > 0) {
      writeCachedCityMandis(cacheKey, rows);
    }
    return {
      rows,
      fromCache: false,
      demo: rows.some((r) => r.demo),
    };
  }

  const cityMandis = getMandis(normState, normDistrict, "demo");
  const joined = await Promise.all(
    cityMandis.map(async (m) => {
      const rec = await getLatestPrice(normCrop, m.id, "demo");
      if (!rec) return null;
      return {
        mandiId: m.id,
        mandiNameEn: m.nameEn,
        mandiNameHi: m.nameHi,
        district: m.district,
        state: m.state,
        crop: rec.crop,
        min: rec.min,
        max: rec.max,
        modal: rec.modal,
        date: rec.date,
        fetchedAt: rec.fetchedAt,
        source: rec.source,
        demo: rec.demo,
      } satisfies CityMandiPriceRow;
    })
  );

  const rows = joined.filter((r): r is CityMandiPriceRow => r !== null);
  if (rows.length > 0) {
    writeCachedCityMandis(cacheKey, rows);
  }
  return { rows, fromCache: false, demo: true };
}
