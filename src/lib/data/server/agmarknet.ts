import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PriceRecord } from "../../types";

// 🔍 Confirm exact data.gov.in resource ID, field names, rate limits, and unit confirmation
// via environment variables in .env.local (never hardcode resource IDs or keys).

export interface DataGovFieldMap {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  arrival_date: string;
  min_price: string;
  max_price: string;
  modal_price: string;
}

export interface AgmarknetFetchResult {
  ok: boolean;
  cached: boolean;
  status: "ok" | "cached" | "unconfigured" | "error";
  records: ReadonlyArray<PriceRecord>;
  fetchedAt: string | null;
  error?: string;
}

interface CacheFileShape {
  fetchedAt: string;
  records: PriceRecord[];
}

const DEFAULT_FIELD_MAP: DataGovFieldMap = {
  state: "state",
  district: "district",
  market: "market",
  commodity: "commodity",
  variety: "variety",
  grade: "grade",
  arrival_date: "arrival_date",
  min_price: "min_price",
  max_price: "max_price",
  modal_price: "modal_price",
};

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export function getCacheFilePath(): string {
  const configured = process.env.AGMARKNET_CACHE_PATH?.trim();
  return path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    configured || path.join("data", "agmarknet-cache.json")
  );
}

export function getFieldMap(): DataGovFieldMap {
  const raw = process.env.DATA_GOV_FIELD_MAP?.trim();
  if (!raw) return DEFAULT_FIELD_MAP;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      return { ...DEFAULT_FIELD_MAP, ...(parsed as Partial<DataGovFieldMap>) };
    }
  } catch {
    // fallback to default mapping
  }
  return DEFAULT_FIELD_MAP;
}

const COMMODITY_TO_CROP_ID: Record<string, string> = {
  wheat: "wheat",
  gehu: "wheat",
  soya: "soybean",
  soyabean: "soybean",
  soybean: "soybean",
  onion: "onion",
  pyaz: "onion",
  tomato: "tomato",
  potato: "potato",
};

export function normalizeCommodityToCropId(commodity: string): string {
  const cleaned = commodity.trim().toLowerCase();
  for (const [key, id] of Object.entries(COMMODITY_TO_CROP_ID)) {
    if (cleaned.includes(key)) return id;
  }
  return cleaned;
}

export function normalizeArrivalDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, "0");
    const mm = dmy[2].padStart(2, "0");
    const yyyy = dmy[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  return new Date().toISOString().slice(0, 10);
}

export function normalizeDataGovRow(
  row: Record<string, unknown>,
  fieldMap: DataGovFieldMap,
  fetchedAt: string,
  unitsConfirmed: boolean
): PriceRecord | null {
  const rawCommodity = String(row[fieldMap.commodity] ?? "").trim();
  const rawMarket = String(row[fieldMap.market] ?? "").trim();
  const rawVariety = String(row[fieldMap.variety] ?? "Standard").trim();
  const rawDate = String(row[fieldMap.arrival_date] ?? "");

  const minVal = Number(row[fieldMap.min_price]);
  const maxVal = Number(row[fieldMap.max_price]);
  const modalVal = Number(row[fieldMap.modal_price]);

  if (
    !rawCommodity ||
    !rawMarket ||
    !Number.isFinite(modalVal) ||
    modalVal <= 0
  ) {
    return null;
  }

  const min = Number.isFinite(minVal) && minVal > 0 ? Math.round(minVal) : Math.round(modalVal);
  const max = Number.isFinite(maxVal) && maxVal > 0 ? Math.round(maxVal) : Math.round(modalVal);

  const sourceLabel = unitsConfirmed
    ? "Agmarknet / data.gov.in"
    : "Agmarknet / data.gov.in (unit unconfirmed — verify dataset)";

  return {
    mandi: rawMarket.toLowerCase(),
    crop: normalizeCommodityToCropId(rawCommodity),
    variety: rawVariety || "Standard",
    date: normalizeArrivalDate(rawDate),
    min,
    max,
    modal: Math.round(modalVal),
    unit: "INR/quintal",
    source: sourceLabel,
    fetchedAt,
    demo: false,
    cached: false,
  };
}

async function readDiskCache(filePath: string): Promise<CacheFileShape | null> {
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "fetchedAt" in parsed &&
      "records" in parsed &&
      Array.isArray((parsed as CacheFileShape).records)
    ) {
      return parsed as CacheFileShape;
    }
    return null;
  } catch {
    return null;
  }
}

async function writeDiskCache(
  filePath: string,
  payload: CacheFileShape
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(payload, null, 2), "utf-8");
}

export interface FetchAgmarknetOptions {
  commodity?: string;
  market?: string;
  limit?: number;
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Fetches latest daily mandi prices from data.gov.in using env/config resource ID & field map.
 * Caches daily; on API failure or timeout serves the last cached records tagged cached:true.
 */
export async function fetchAgmarknetLive(
  options: FetchAgmarknetOptions = {}
): Promise<AgmarknetFetchResult> {
  const cachePath = getCacheFilePath();
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim() ?? "";
  const resourceId = process.env.DATA_GOV_RESOURCE_ID?.trim() ?? "";
  const unitsConfirmed = process.env.DATA_GOV_UNITS_CONFIRMED === "true";
  const timeoutMs = Number(process.env.DATA_GOV_TIMEOUT_MS || 4500);

  const cachedData = await readDiskCache(cachePath);
  const nowMs = Date.now();
  const isCacheFresh =
    cachedData !== null &&
    !options.forceRefresh &&
    nowMs - Date.parse(cachedData.fetchedAt) < CACHE_TTL_MS;

  if (isCacheFresh && cachedData) {
    return {
      ok: true,
      cached: false,
      status: "ok",
      records: filterRecords(cachedData.records, options.commodity, options.market),
      fetchedAt: cachedData.fetchedAt,
    };
  }

  if (!apiKey || !resourceId) {
    if (cachedData && cachedData.records.length > 0) {
      return {
        ok: true,
        cached: true,
        status: "cached",
        records: filterRecords(cachedData.records, options.commodity, options.market).map(
          (r) => ({ ...r, cached: true, source: `${r.source} (cached)` })
        ),
        fetchedAt: cachedData.fetchedAt,
      };
    }
    return {
      ok: false,
      cached: false,
      status: "unconfigured",
      records: [],
      fetchedAt: null,
      error: "missing_data_gov_config",
    };
  }

  try {
    const fieldMap = getFieldMap();
    const url = new URL(`https://api.data.gov.in/resource/${encodeURIComponent(resourceId)}`);
    url.searchParams.set("api-key", apiKey);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", String(options.limit ?? 200));

    if (options.commodity) {
      url.searchParams.set(`filters[${fieldMap.commodity}]`, options.commodity);
    }
    if (options.market) {
      url.searchParams.set(`filters[${fieldMap.market}]`, options.market);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const fetcher = options.fetchImpl ?? fetch;
    const res = await fetcher(url.toString(), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`data_gov_http_${res.status}`);
    }

    const json: unknown = await res.json();
    const rawRows =
      typeof json === "object" &&
      json !== null &&
      "records" in json &&
      Array.isArray((json as { records: unknown[] }).records)
        ? (json as { records: Array<Record<string, unknown>> }).records
        : [];

    const fetchedAt = new Date().toISOString();
    const normalized = rawRows
      .map((row) => normalizeDataGovRow(row, fieldMap, fetchedAt, unitsConfirmed))
      .filter((r): r is PriceRecord => r !== null);

    await writeDiskCache(cachePath, { fetchedAt, records: normalized });

    return {
      ok: true,
      cached: false,
      status: "ok",
      records: filterRecords(normalized, options.commodity, options.market),
      fetchedAt,
    };
  } catch (err) {
    if (cachedData && cachedData.records.length > 0) {
      return {
        ok: true,
        cached: true,
        status: "cached",
        records: filterRecords(cachedData.records, options.commodity, options.market).map(
          (r) => ({ ...r, cached: true, source: `${r.source} (cached)` })
        ),
        fetchedAt: cachedData.fetchedAt,
        error: err instanceof Error ? err.message : "upstream_failed",
      };
    }

    return {
      ok: false,
      cached: false,
      status: "error",
      records: [],
      fetchedAt: null,
      error: err instanceof Error ? err.message : "upstream_failed",
    };
  }
}

function filterRecords(
  records: ReadonlyArray<PriceRecord>,
  commodity?: string,
  market?: string
): ReadonlyArray<PriceRecord> {
  return records.filter((r) => {
    if (commodity && r.crop !== normalizeCommodityToCropId(commodity)) {
      return false;
    }
    if (market && !r.mandi.includes(market.trim().toLowerCase())) {
      return false;
    }
    return true;
  });
}

export async function inspectAgmarknetHealth(): Promise<{
  configured: boolean;
  lastFetchedAt: string | null;
  cachedCount: number;
}> {
  const configured = Boolean(
    process.env.DATA_GOV_IN_API_KEY?.trim() &&
      process.env.DATA_GOV_RESOURCE_ID?.trim()
  );
  const cache = await readDiskCache(getCacheFilePath());
  return {
    configured,
    lastFetchedAt: cache?.fetchedAt ?? null,
    cachedCount: cache?.records.length ?? 0,
  };
}
