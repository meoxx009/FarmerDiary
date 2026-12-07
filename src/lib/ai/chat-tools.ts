import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/auth/supabase-admin";
import {
  CROPS,
  getCropById,
  getDistrictCoordinates,
  getForecast,
  getHistory,
  getLatestPrice,
  getLatestPricesForCrop,
  getMandisInDistrict,
  getMandisInState,
  getMspForCrop,
  listWarehouses,
  matchStateAndDistrict,
  resolveCropId,
} from "@/lib/data";
import { fetchAgmarknetLive } from "@/lib/data/server/agmarknet";
import { getStoredPriceHistory } from "@/lib/data/server/history-store";
import { loadWarehousesServer } from "@/lib/data/server/wdra-loader";
import {
  breakdown,
  calculateProfitBreakdown,
  compare as compareProfitBreakdowns,
  evaluateDecision,
  forecastSeries,
  netPerQuintal,
  suggest as suggestProfitChoice,
} from "@/lib/engine";
import { evaluateSeasonPlan } from "@/lib/engine/planner";
import { PLANNER_CONFIG } from "@/lib/engine/planner/planner.config";
import { getYieldReference } from "@/lib/engine/planner/prefill";
import enDict from "@/i18n/en.json";
import hiDict from "@/i18n/hi.json";
import {
  buildOpenMeteoForecastUrl,
  normalizeOpenMeteoResponse,
  toWeatherForecastForAdvice,
  type NormalizedWeatherPayload,
  type OpenMeteoForecastRaw,
  type WmoConditionKey,
} from "@/lib/open-meteo";
import {
  buildWeatherAdvice,
  resolveI18nTemplate,
  type FarmAdviceCard,
  type FarmAdviceStage,
  type FarmAdviceTopic,
} from "@/lib/weather/advice";
import { getNextSeason, getSeasonFor, getToday } from "@/lib/season";
import type {
  ConfidenceLevel,
  DataMode,
  DecisionOutcome,
  PriceRecord,
  WeatherDay,
  PriceSeries,
  SeasonType,
  WeatherForecast,
} from "@/lib/types";

export const DiaryContextSchema = z.object({
  totalSpent: z.number().nonnegative(),
  entryCount: z.number().int().nonnegative(),
  crop: z.string().optional(),
});

export const ChatHistoryItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1).max(1000),
  uiOnly: z.boolean().optional(),
});

export type ChatHistoryItem = z.infer<typeof ChatHistoryItemSchema>;

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z.array(ChatHistoryItemSchema).optional(),
  locale: z.enum(["hi", "en"]).default("hi"),
  context: z
    .object({
      state: z.string().max(16).optional().default(""),
      district: z.string().max(32).optional().default(""),
      crop: z.string().max(32).optional().default("wheat"),
      lastCrop: z.string().max(32).optional(),
      demoMode: z.boolean().optional().default(true),
      today: z.string().max(16).optional(),
      season: z.enum(["kharif", "rabi", "zaid"]).optional(),
      geoLocation: z
        .object({
          latitude: z.number().min(-90).max(90),
          longitude: z.number().min(-180).max(180),
        })
        .optional(),
      diarySummary: DiaryContextSchema.optional(),
    })
    .default({ state: "", district: "", crop: "wheat", demoMode: true }),
  stream: z.boolean().optional(),
  simulateToolFailure: z.boolean().optional(),
});

export type ChatRequestInput = z.infer<typeof ChatRequestSchema>;

export interface ChatToolPriceCard {
  kind: "price";
  crop: string;
  mandi: string;
  modal: number;
  min: number;
  max: number;
  unit: "INR/quintal";
  source: string;
  fetchedAt: string;
  demo: boolean;
}

export interface ChatToolMandisCard {
  kind: "mandis";
  crop: string;
  items: ReadonlyArray<{
    mandi: string;
    modal: number;
    source: string;
    fetchedAt: string;
    demo: boolean;
  }>;
}

export interface ChatToolForecastCard {
  kind: "forecast";
  crop: string;
  mandi: string;
  low: number;
  high: number;
  confidence: ConfidenceLevel;
  reason: string;
  demo: boolean;
}

export interface ChatToolDecisionCard {
  kind: "decision";
  crop: string;
  outcome: DecisionOutcome;
  rangeLow: number;
  rangeHigh: number;
  confidence: ConfidenceLevel;
  reason: string;
  targetMandi?: string;
}

export interface ChatToolProfitCard {
  kind: "profit";
  crop: string;
  price: number;
  quantity: number;
  netPerQuintal: number;
  totalProfit: number;
}

export interface ChatToolWeatherCard {
  kind: "weather";
  locationLabel: string;
  tempMinC: number;
  tempMaxC: number;
  rainProbPct: number;
  windKmh: number;
  adviceTitle: string;
  adviceSource: string;
  source: string;
  fetchedAt: string;
  demo: boolean;
}

export interface ChatToolDiaryCard {
  kind: "diary";
  crop: string;
  totalSpent: number;
  entryCount: number;
}

export interface ChatToolLinkCard {
  kind: "link";
  href: string;
  labelEn: string;
  labelHi: string;
}

export type ChatToolCard =
  | ChatToolPriceCard
  | ChatToolMandisCard
  | ChatToolForecastCard
  | ChatToolDecisionCard
  | ChatToolProfitCard
  | ChatToolWeatherCard
  | ChatToolDiaryCard
  | ChatToolLinkCard;

function resolvePrimaryMandiId(state: string, district: string): string {
  const byDist = district ? getMandisInDistrict(district) : [];
  if (byDist[0]) return byDist[0].id;
  const byState = state ? getMandisInState(state) : [];
  if (byState[0]) return byState[0].id;
  return "";
}

export async function toolGetLatestPrice(
  crop: string,
  mandi: string,
  mode: DataMode,
  state = "",
  district = ""
): Promise<ChatToolPriceCard | null> {
  if (mode === "live") {
    const liveRes = await fetchAgmarknetLive({
      commodity: crop,
      market: mandi || undefined,
    });
    const fallbackAll =
      liveRes.records.length > 0
        ? liveRes
        : await fetchAgmarknetLive({ commodity: crop });

    if (!fallbackAll.records.length) {
      return null;
    }

    const localSet = new Set([
      ...getMandisInDistrict(district).map((m) => m.id.toLowerCase()),
      ...getMandisInState(state).map((m) => m.id.toLowerCase()),
    ]);
    const rec =
      fallbackAll.records.find((r) => r.mandi.toLowerCase() === mandi.toLowerCase()) ??
      fallbackAll.records.find((r) => localSet.has(r.mandi.toLowerCase())) ??
      fallbackAll.records[0];

    if (!rec) return null;
    return {
      kind: "price",
      crop: rec.crop,
      mandi: rec.mandi,
      modal: rec.modal,
      min: rec.min,
      max: rec.max,
      unit: rec.unit,
      source: rec.source,
      fetchedAt: rec.fetchedAt,
      demo: false,
    };
  }

  const rec = await getLatestPrice(crop, mandi, mode);
  if (!rec) return null;
  return {
    kind: "price",
    crop: rec.crop,
    mandi: rec.mandi,
    modal: rec.modal,
    min: rec.min,
    max: rec.max,
    unit: rec.unit,
    source: rec.source,
    fetchedAt: rec.fetchedAt,
    demo: rec.demo,
  };
}

export async function toolGetNearbyMandis(
  crop: string,
  state: string,
  district: string,
  mode: DataMode
): Promise<ChatToolMandisCard | null> {
  const all =
    mode === "live"
      ? (await fetchAgmarknetLive({ commodity: crop })).records
      : await getLatestPricesForCrop(crop, mode);
  if (all.length === 0) return null;

  const localMandis = new Set([
    ...getMandisInDistrict(district).map((m) => m.id.toLowerCase()),
    ...getMandisInState(state).map((m) => m.id.toLowerCase()),
  ]);

  const sorted = [...all].sort((a, b) => {
    const aLocal = localMandis.has(a.mandi.toLowerCase()) ? 0 : 1;
    const bLocal = localMandis.has(b.mandi.toLowerCase()) ? 0 : 1;
    if (aLocal !== bLocal) return aLocal - bLocal;
    return b.modal - a.modal;
  });

  return {
    kind: "mandis",
    crop,
    items: sorted.slice(0, 3).map((r) => ({
      mandi: r.mandi,
      modal: r.modal,
      source: r.source,
      fetchedAt: r.fetchedAt,
      demo: r.demo,
    })),
  };
}

export function toolGetMspContext(crop: string) {
  return getMspForCrop(crop);
}

export async function toolGetForecastRange(
  crop: string,
  mandi: string,
  mode: DataMode
): Promise<ChatToolForecastCard | null> {
  const history = await getHistory(crop, mandi, 12, mode);
  if (!history) return null;
  const fc = forecastSeries(history, 7);
  if (fc.days.length === 0) return null;
  const lastDay = fc.days[fc.days.length - 1];
  return {
    kind: "forecast",
    crop,
    mandi,
    low: lastDay.low,
    high: lastDay.high,
    confidence: fc.confidence,
    reason: fc.reason,
    demo: fc.demo,
  };
}

export async function toolGetDecision(
  crop: string,
  state: string,
  district: string,
  mode: DataMode,
  quantity = 10
): Promise<ChatToolDecisionCard | null> {
  const cropMeta = getCropById(crop);
  if (!cropMeta) return null;

  const mandiId = resolvePrimaryMandiId(state, district);
  if (!mandiId) return null;
  const [latest, allCrop, history6m, warehouses] = await Promise.all([
    getLatestPrice(cropMeta.id, mandiId, mode),
    getLatestPricesForCrop(cropMeta.id, mode),
    getHistory(cropMeta.id, mandiId, 6, mode),
    listWarehouses({ state: state || undefined }, mode),
  ]);

  if (!latest) return null;

  const currentNet = Math.round(
    netPerQuintal({
      price: latest.modal,
      commissionPct: 0.02,
      mandiFeePct: 0.01,
      shrinkagePct: 0.01,
      transportPerQtl: 0,
      loadingPerQtl: 20,
    })
  );

  const others = allCrop
    .filter((r) => r.mandi !== mandiId)
    .map((r) => ({
      name: r.mandi,
      netPerQuintal: Math.round(
        netPerQuintal({
          price: r.modal,
          commissionPct: 0.02,
          mandiFeePct: 0.01,
          shrinkagePct: 0.01,
          transportPerQtl: 80,
          loadingPerQtl: 20,
        })
      ),
    }));

  const fc30 = history6m ? forecastSeries(history6m, 30) : null;
  const day30 = fc30?.days[fc30.days.length - 1] ?? null;
  const wh = warehouses[0];
  const storageCostPerQtl = wh
    ? Math.round(wh.pricePerMonth / 10)
    : cropMeta.storable === true
      ? 15
      : 34;

  const decision = evaluateDecision({
    crop: {
      id: cropMeta.id,
      storable: cropMeta.storable,
      perishable: cropMeta.perishable,
    },
    quantity,
    currentMandi: { name: mandiId, netPerQuintal: currentNet },
    otherMandis: others,
    forecastAfterStorage:
      day30 && fc30
        ? {
            low: day30.low,
            mid: Math.round((day30.low + day30.high) / 2),
            high: day30.high,
            confidence: fc30.confidence,
            reason: fc30.reason,
          }
        : null,
    storageCostPerQtl,
    storageMonths: 1,
    annualInterestRate: 0.07,
  });

  return {
    kind: "decision",
    crop: cropMeta.id,
    outcome: decision.outcome,
    rangeLow: decision.expectedRange.low,
    rangeHigh: decision.expectedRange.high,
    confidence: decision.confidence,
    reason: decision.reason,
    targetMandi: decision.targetMandi,
  };
}

export async function toolCalcNetProfit(
  crop: string,
  state: string,
  district: string,
  mode: DataMode,
  quantity = 10,
  seasonCost = 0
): Promise<ChatToolProfitCard | null> {
  const mandiId = resolvePrimaryMandiId(state, district);
  if (!mandiId) return null;
  const latest = await getLatestPrice(crop, mandiId, mode);
  if (!latest) return null;

  const breakdown = calculateProfitBreakdown({
    price: latest.modal,
    quantity,
    commissionPct: 0.02,
    mandiFeePct: 0.01,
    shrinkagePct: 0.01,
    tripTransportTotal: 500,
    loadingPerQtl: 20,
    seasonCost,
  });

  return {
    kind: "profit",
    crop,
    price: latest.modal,
    quantity,
    netPerQuintal: Math.round(breakdown.netPerQuintal),
    totalProfit: Math.round(breakdown.totalProfit),
  };
}

export interface FormattedFarmAdviceItem {
  id: string;
  category: FarmAdviceTopic;
  verdict: string;
  priority: 1 | 2 | 3;
  isWarning: boolean;
  title: string;
  reason: string;
  bestWindow?: FarmAdviceCard["bestWindow"];
  cropNote?: string;
  actionHref?: string;
  params: Record<string, string | number>;
}

export interface ToolFarmAdviceResult {
  status: "OK" | "NO_DATA" | "NEEDS_LOCATION";
  location: string;
  cards: ReadonlyArray<FormattedFarmAdviceItem>;
  updatedAt: string | null;
  source: "Open-Meteo";
  weatherCard: ChatToolWeatherCard | null;
}

function dayConditionToWmoKey(cond: WeatherDay["condition"]): WmoConditionKey {
  if (cond === "rain") return "rain";
  if (cond === "partly_cloudy") return "partly_cloudy";
  if (cond === "wind") return "partly_cloudy";
  return "clear";
}

function normalizedFromDemoForecast(
  forecast: WeatherForecast
): NormalizedWeatherPayload {
  return {
    source: "Open-Meteo",
    fetchedAt: forecast.fetchedAt,
    timezone: "Asia/Kolkata",
    current: {
      temperature: forecast.days[0]?.tempMaxC ?? null,
      feelsLike: forecast.days[0]?.tempMaxC ?? null,
      humidity: forecast.days[0]?.humidityPct ?? null,
      windKmph: forecast.days[0]?.windKmh ?? null,
      gustKmph: null,
      rainMm: forecast.days[0]?.rainMm ?? null,
      weatherCode: null,
      conditionKey: dayConditionToWmoKey(forecast.days[0]?.condition ?? "clear"),
      isDay: true,
    },
    today: {
      max: forecast.days[0]?.tempMaxC ?? null,
      min: forecast.days[0]?.tempMinC ?? null,
      rainProbability: forecast.days[0]?.rainProbPct ?? null,
      windMaxKmh: forecast.days[0]?.windKmh ?? null,
      windGustsMaxKmh: null,
      et0Mm: null,
      sunrise: null,
      sunset: null,
    },
    daily: forecast.days.map((d) => ({
      date: d.date,
      min: d.tempMinC,
      max: d.tempMaxC,
      weatherCode: null,
      conditionKey: dayConditionToWmoKey(d.condition),
      rainProbability: d.rainProbPct,
      rainMm: d.rainMm,
      windMaxKmh: d.windKmh,
      windGustsMaxKmh: null,
      et0Mm: null,
      sunrise: null,
      sunset: null,
    })),
    hourlyRain: forecast.hourlyRain ? [...forecast.hourlyRain] : undefined,
  };
}

async function fetchLiveNormalizedOpenMeteo(
  lat: number,
  lon: number
): Promise<NormalizedWeatherPayload | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(buildOpenMeteoForecastUrl(lat, lon), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as OpenMeteoForecastRaw;
    return normalizeOpenMeteoResponse(raw);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function toolGetFarmAdvice(params: {
  topic?: FarmAdviceTopic | "overview";
  crop?: string | null;
  state: string;
  district: string;
  mode: DataMode;
  locale: "hi" | "en";
  season?: SeasonType;
  stage?: FarmAdviceStage | null;
  geoLocation?: { latitude: number; longitude: number };
}): Promise<ToolFarmAdviceResult> {
  if (!params.state && !params.district && !params.geoLocation) {
    return {
      status: "NEEDS_LOCATION",
      location: "",
      cards: [],
      updatedAt: null,
      source: "Open-Meteo",
      weatherCard: null,
    };
  }
  const coords = params.geoLocation
    ? { lat: params.geoLocation.latitude, lon: params.geoLocation.longitude }
    : getDistrictCoordinates(params.state, params.district);

  let normalized: NormalizedWeatherPayload | null = null;
  if (params.mode === "live" || params.mode === "demo") {
    normalized = await fetchLiveNormalizedOpenMeteo(coords.lat, coords.lon);
  }
  let demoFlag = false;
  if (!normalized && params.mode === "demo") {
    const demoForecast = await getForecast(coords.lat, coords.lon, "demo");
    if (demoForecast) {
      normalized = normalizedFromDemoForecast(demoForecast);
      demoFlag = true;
    }
  }
  if (!normalized || normalized.daily.length === 0) {
    return {
      status: "NO_DATA",
      location: params.district || params.state || "GPS location",
      cards: [],
      updatedAt: null,
      source: "Open-Meteo",
      weatherCard: null,
    };
  }

  const activeSeason = params.season ?? getSeasonFor(getToday()).id;
  const rawCards = buildWeatherAdvice({
    forecast: normalized,
    crop: params.crop ?? null,
    stage: params.stage ?? null,
    season: activeSeason,
  });

  const dict = (params.locale === "hi" ? hiDict : enDict) as unknown as Record<
    string,
    unknown
  >;
  const topic = params.topic ?? "overview";
  const selected =
    topic === "overview"
      ? rawCards.slice(0, 4)
      : rawCards.filter((c: FarmAdviceCard) => c.category === topic);
  const finalCards = selected.length > 0 ? selected : rawCards.slice(0, 2);

  const formattedCards: FormattedFarmAdviceItem[] = finalCards.map((c: FarmAdviceCard) => ({
    id: c.id,
    category: c.category,
    verdict: c.verdict,
    priority: c.priority,
    isWarning: c.isWarning,
    title: resolveI18nTemplate(dict, c.titleKey, c.params),
    reason: resolveI18nTemplate(dict, c.reasonKey, c.params),
    bestWindow: c.bestWindow,
    cropNote: c.cropNote
      ? params.locale === "hi"
        ? c.cropNote.hi
        : c.cropNote.en
      : undefined,
    actionHref: c.actionHref,
    params: c.params,
  }));

  const todayDay = normalized.daily[0];
  const topFormatted = formattedCards[0];
  const weatherCard: ChatToolWeatherCard = {
    kind: "weather",
    locationLabel: params.district || params.state || "GPS location",
    tempMinC: Math.round(todayDay.min ?? 0),
    tempMaxC: Math.round(todayDay.max ?? 0),
    rainProbPct: Math.round(todayDay.rainProbability ?? 0),
    windKmh: Math.round(
      todayDay.windMaxKmh ?? normalized.current.windKmph ?? 0
    ),
    adviceTitle: topFormatted?.title ?? "",
    adviceSource: "Open-Meteo forecast · rules v1",
    source: "Open-Meteo",
    fetchedAt: normalized.fetchedAt,
    demo: demoFlag,
  };

  return {
    status: "OK",
    location: weatherCard.locationLabel,
    cards: formattedCards,
    updatedAt: normalized.fetchedAt,
    source: "Open-Meteo",
    weatherCard,
  };
}

export async function toolGetWeather(
  state: string,
  district: string,
  crop: string,
  mode: DataMode,
  locale: "hi" | "en",
  season?: SeasonType,
  geoLocation?: { latitude: number; longitude: number },
  dayIndex = 0
): Promise<ChatToolWeatherCard | null> {
  if (!state && !district && !geoLocation) {
    return null;
  }
  const coords = geoLocation
    ? { lat: geoLocation.latitude, lon: geoLocation.longitude }
    : getDistrictCoordinates(state, district);
  let normalized: NormalizedWeatherPayload | null = null;
  if (mode === "live" || mode === "demo") {
    normalized = await fetchLiveNormalizedOpenMeteo(coords.lat, coords.lon);
  }
  let demoFlag = false;
  let sourceLabel = "Open-Meteo";
  if (!normalized && mode === "demo") {
    const demoForecast = await getForecast(coords.lat, coords.lon, "demo");
    if (demoForecast) {
      normalized = normalizedFromDemoForecast(demoForecast);
      demoFlag = true;
      sourceLabel = demoForecast.source;
    }
  }
  if (!normalized || normalized.daily.length === 0) return null;

  const activeSeason = season ?? getSeasonFor(getToday()).id;
  const clampedIdx = Math.min(Math.max(0, dayIndex), normalized.daily.length - 1);
  const targetDay = normalized.daily[clampedIdx] ?? normalized.daily[0];
  const advice = buildWeatherAdvice({
    forecast: normalized,
    crop: crop || null,
    season: activeSeason,
  });
  const topAdvice = advice[0];
  const dict = (locale === "hi" ? hiDict : enDict) as unknown as Record<
    string,
    unknown
  >;

  return {
    kind: "weather",
    locationLabel: district || state || "GPS location",
    tempMinC: Math.round(targetDay.min ?? 0),
    tempMaxC: Math.round(targetDay.max ?? 0),
    rainProbPct: Math.round(targetDay.rainProbability ?? 0),
    windKmh: Math.round(
      targetDay.windMaxKmh ??
        (clampedIdx === 0 ? normalized.current.windKmph ?? 0 : 0)
    ),
    adviceTitle: topAdvice
      ? resolveI18nTemplate(dict, topAdvice.titleKey, topAdvice.params)
      : "",
    adviceSource: "Open-Meteo forecast · rules v1",
    source: sourceLabel,
    fetchedAt: normalized.fetchedAt,
    demo: demoFlag,
  };
}

export function toolGetDiarySummary(
  crop: string,
  diarySummary?: z.infer<typeof DiaryContextSchema>
): ChatToolDiaryCard {
  return {
    kind: "diary",
    crop,
    totalSpent: Math.round(diarySummary?.totalSpent ?? 0),
    entryCount: diarySummary?.entryCount ?? 0,
  };
}

export const CHAT_GEMINI_TOOL_DECLARATIONS = [
  {
    name: "get_mandi_prices",
    description:
      "Fetch latest daily mandi prices (modal, min, max per quintal) for an Indian agricultural crop in a state/district or across nearby mandis.",
    parameters: {
      type: "object" as const,
      properties: {
        crop: {
          type: "string",
          description: "Crop name or ID (e.g. wheat, soybean, onion, tomato, potato, chana, mustard).",
        },
        state: {
          type: "string",
          description: "Optional Indian state name or code (e.g. mp, rj, mh, up).",
        },
        district: {
          type: "string",
          description: "Optional district or mandi city name (e.g. indore, bhopal, sehore, kota).",
        },
      },
      required: ["crop"],
    },
  },
  {
    name: "get_price_trend",
    description:
      "Fetch historical mandi price series and 7-day forecast range for a crop and market over recent days (returns NO_DATA or Not enough history yet if fewer than 14 days exist).",
    parameters: {
      type: "object" as const,
      properties: {
        crop: {
          type: "string",
          description: "Crop name or ID.",
        },
        market: {
          type: "string",
          description: "Optional mandi or city name (e.g. bhopal, indore, sehore).",
        },
        days: {
          type: "integer",
          description: "Lookback window in days (between 7 and 180, default 30).",
        },
      },
      required: ["crop"],
    },
  },
  {
    name: "get_msp",
    description:
      "Fetch official Minimum Support Price (MSP) for a crop from verified CACP/PIB records in data/msp.json.",
    parameters: {
      type: "object" as const,
      properties: {
        crop: {
          type: "string",
          description: "Crop name or ID.",
        },
      },
      required: ["crop"],
    },
  },
  {
    name: "get_weather",
    description:
      "Fetch real 7-day Open-Meteo weather forecast and farm weather advisory for coordinates or saved location.",
    parameters: {
      type: "object" as const,
      properties: {
        lat: {
          type: "number",
          description: "Latitude (-90 to 90). Optional if user saved location is available.",
        },
        lng: {
          type: "number",
          description: "Longitude (-180 to 180). Optional if user saved location is available.",
        },
        state: {
          type: "string",
          description: "Optional state fallback when lat/lng not provided.",
        },
        district: {
          type: "string",
          description: "Optional district/city fallback when lat/lng not provided.",
        },
      },
    },
  },
  {
    name: "getFarmAdvice",
    description:
      "Get deterministic forecast-based farming advice cards from Open-Meteo weather (spray window, fertilizer timing, irrigation, sowing, harvest/drying, frost, heat, wind/storm, disease pressure, storage/transport, or overview). Returns {status, cards, updatedAt, source}.",
    parameters: {
      type: "object" as const,
      properties: {
        topic: {
          type: "string",
          enum: [
            "spray",
            "fertilizer",
            "irrigation",
            "sowing",
            "field_work",
            "harvest",
            "frost",
            "heat",
            "wind",
            "disease",
            "storage",
            "overview",
          ],
          description: "Farming topic to evaluate against the forecast.",
        },
        crop: {
          type: "string",
          description: "Optional crop name or ID.",
        },
        location: {
          type: "string",
          description: "Optional district, city, or state name.",
        },
        stage: {
          type: "string",
          enum: ["sowing", "vegetative", "flowering", "grain-fill", "harvest"],
          description: "Optional crop growth stage.",
        },
      },
      required: ["topic"],
    },
  },
  {
    name: "compare_mandis",
    description:
      "Compare net realisation and profit across mandis/cities for a crop and quantity using the deterministic profit engine.",
    parameters: {
      type: "object" as const,
      properties: {
        crop: {
          type: "string",
          description: "Crop name or ID.",
        },
        qty: {
          type: "number",
          description: "Quantity in quintals (default 10).",
        },
        cities: {
          type: "array",
          items: { type: "string" },
          description: "Optional list of up to 4 mandi/city names to compare.",
        },
      },
      required: ["crop"],
    },
  },
  {
    name: "get_planner_risk",
    description:
      "Evaluate upcoming season suitability, risk score (0-100 across 5 factors), and market signal range for a crop in a season using the Season Planner engine.",
    parameters: {
      type: "object" as const,
      properties: {
        crop: {
          type: "string",
          description: "Crop name or ID.",
        },
        season: {
          type: "string",
          enum: ["kharif", "rabi", "zaid"],
          description: "Season to evaluate (kharif, rabi, or zaid).",
        },
      },
      required: ["crop"],
    },
  },
  {
    name: "search_warehouses",
    description:
      "Search verified WDRA storage warehouses/cold storages by state and optional district.",
    parameters: {
      type: "object" as const,
      properties: {
        state: {
          type: "string",
          description: "Indian state name or code (e.g. mp, rj).",
        },
        district: {
          type: "string",
          description: "Optional district name.",
        },
      },
    },
  },
] as const;

export interface ExecutedChatToolResult {
  toolName: string;
  response: Record<string, unknown>;
  cards: ReadonlyArray<ChatToolCard>;
  source?: string;
  fetchedAt?: string;
  includeAdviceDisclaimer: boolean;
}

const CROP_ALIAS_HINTS: Readonly<Record<string, string>> = {
  soyabean: "soybean",
  soya: "soybean",
  gehu: "wheat",
  gehun: "wheat",
  pyaz: "onion",
  pyaj: "onion",
  kanda: "onion",
  tamatar: "tomato",
  aloo: "potato",
  aalu: "potato",
  chana: "gram",
  sarson: "mustard",
  sarso: "mustard",
  makka: "maize",
  bhutta: "maize",
  corn: "maize",
  dhan: "paddy",
  dhaan: "paddy",
  chawal: "rice",
  parmal: "rice",
  bajra: "bajra",
  bajri: "bajra",
  jowar: "jowar",
  moong: "moong",
  urad: "urad",
  arhar: "pigeon_pea",
  tuar: "pigeon_pea",
  tur: "pigeon_pea",
  masoor: "lentil",
  mungfali: "groundnut",
  moongfali: "groundnut",
  kapas: "cotton",
  ganna: "sugarcane",
  lahsun: "garlic",
  haldi: "turmeric",
  jeera: "cumin",
  dhaniya: "coriander",
};

function sanitizeShortString(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function validateAllowedCrop(rawCrop: unknown): ReturnType<typeof getCropById> {
  const cleaned = sanitizeShortString(rawCrop, 64);
  if (!cleaned) return null;
  const direct = getCropById(cleaned);
  if (direct) return direct;
  const aliased = CROP_ALIAS_HINTS[cleaned.toLowerCase()];
  if (aliased) return getCropById(aliased);
  const resolved = resolveCropId(cleaned);
  return getCropById(resolved);
}

/**
 * Matches any English, Hindi (Devanagari), or Hinglish crop term inside free text
 * against CROP_ALIAS_HINTS + the full CROPS catalogue.
 */
export function detectExplicitCropFromText(text: string): string | null {
  const lower = text.replace(/\u093C/g, "").trim().toLowerCase();
  if (!lower) return null;

  for (const [alias, cropId] of Object.entries(CROP_ALIAS_HINTS)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(lower)) {
      return cropId;
    }
  }

  for (const c of CROPS) {
    const terms = [c.nameHi, c.nameEn.toLowerCase(), c.id, ...c.aliases];
    for (const term of terms) {
      const cleanTerm = term.replace(/\u093C/g, "").trim().toLowerCase();
      if (cleanTerm.length < 3) continue;
      if (/[\u0900-\u097F]/.test(cleanTerm)) {
        if (lower.includes(cleanTerm)) return c.id;
      } else {
        const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(lower)) {
          return c.id;
        }
      }
    }
  }

  const tokens = lower.split(/[\s,?.!।/]+/).filter((t) => t.length >= 3);
  for (const token of tokens) {
    const match = validateAllowedCrop(token);
    if (match) return match.id;
  }
  return null;
}

function isRealPricesEnabled(demoMode: boolean): boolean {
  if (!demoMode) return true;
  return (
    process.env.DATA_MODE === "live" &&
    process.env.DATA_GOV_UNITS_CONFIRMED === "true"
  );
}

function resolveStateDistrictFilter(
  rawState: string,
  rawDistrict: string,
  ctxState: string,
  ctxDistrict: string
): { stateCode: string; districtCode: string } {
  if (rawState || rawDistrict) {
    const matched = matchStateAndDistrict(rawState, rawDistrict);
    if (matched.stateCode || matched.districtCode) {
      return {
        stateCode: matched.stateCode || ctxState,
        districtCode: matched.districtCode || ctxDistrict,
      };
    }
  }
  return {
    stateCode: rawState.toLowerCase() || ctxState,
    districtCode: rawDistrict.toLowerCase() || ctxDistrict,
  };
}

async function queryMandiHistoryFromSupabaseOrStore(
  cropId: string,
  marketId: string,
  months: number
): Promise<PriceSeries | null> {
  const admin = createSupabaseAdminClient();
  if (admin) {
    try {
      const sinceDt = new Date();
      sinceDt.setUTCDate(sinceDt.getUTCDate() - months * 30);
      const sinceIso = sinceDt.toISOString().slice(0, 10);
      const { data, error } = await admin
        .from("mandi_prices")
        .select("market, commodity, variety, arrival_date, min_price, max_price, modal_price, fetched_at")
        .ilike("commodity", cropId)
        .gte("arrival_date", sinceIso)
        .order("arrival_date", { ascending: true })
        .limit(365);

      if (!error && Array.isArray(data) && data.length > 0) {
        const marketLower = marketId.toLowerCase();
        const matching = data.filter(
          (r) =>
            typeof r.market === "string" &&
            (r.market.toLowerCase() === marketLower ||
              r.market.toLowerCase().includes(marketLower))
        );
        const rowsToUse = matching.length > 0 ? matching : data;
        const points = rowsToUse.map((r) => ({
          date: String(r.arrival_date),
          min: typeof r.min_price === "number" ? Math.round(r.min_price) : null,
          max: typeof r.max_price === "number" ? Math.round(r.max_price) : null,
          modal: typeof r.modal_price === "number" ? Math.round(r.modal_price) : null,
        }));
        const latest = rowsToUse[rowsToUse.length - 1];
        return {
          crop: cropId,
          mandi: String(latest?.market ?? marketId).toLowerCase(),
          variety: String(latest?.variety ?? "Standard"),
          unit: "INR/quintal",
          points,
          availableDays: points.filter((p) => p.modal !== null).length,
          source: "Agmarknet / Supabase mandi_prices",
          fetchedAt: String(latest?.fetched_at ?? new Date().toISOString()),
          demo: false,
        };
      }
    } catch {
      // fall back cleanly to file-backed stored history
    }
  }
  return getStoredPriceHistory(cropId, marketId, months);
}

async function fetchLiveOpenMeteoForecast(
  lat: number,
  lon: number
): Promise<WeatherForecast | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(buildOpenMeteoForecastUrl(lat, lon), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as OpenMeteoForecastRaw;
    const normalized = normalizeOpenMeteoResponse(raw);
    if (!normalized) return null;
    return toWeatherForecastForAdvice(normalized, lat, lon);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function executeChatFunctionCall(
  name: string,
  rawArgs: Record<string, unknown>,
  input: ChatRequestInput
): Promise<ExecutedChatToolResult> {
  if (input.simulateToolFailure) {
    return {
      toolName: name,
      response: { status: "NO_DATA", code: "NO_DATA", message: "Abhi data nahi mila" },
      cards: [],
      includeAdviceDisclaimer: false,
    };
  }

  try {
    const result = await executeChatFunctionCallInner(name, rawArgs, input);
    const resp = result.response;
    if (!("status" in resp)) {
      const code = typeof resp.code === "string" ? resp.code : "";
      const derivedStatus =
        code === "MISSING_LOCATION"
          ? "NEEDS_LOCATION"
          : code === "NO_DATA" || code === "UNKNOWN_TOOL"
            ? "NO_DATA"
            : resp.demo === true
              ? "DEMO"
              : "OK";
      result.response = {
        status: derivedStatus,
        ...(result.source ? { source: result.source } : {}),
        ...(result.fetchedAt ? { updatedAt: result.fetchedAt } : {}),
        ...resp,
      };
    }
    return result;
  } catch (err) {
    const safeMsg = err instanceof Error ? err.message.slice(0, 80) : "Tool error";
    return {
      toolName: name,
      response: {
        status: "NO_DATA",
        code: "TOOL_ERROR",
        error: safeMsg,
        message: "Abhi data nahi mila",
      },
      cards: [],
      includeAdviceDisclaimer: false,
    };
  }
}

async function executeChatFunctionCallInner(
  name: string,
  rawArgs: Record<string, unknown>,
  input: ChatRequestInput
): Promise<ExecutedChatToolResult> {

  const realPricesActive =
    process.env.DATA_MODE === "live" &&
    process.env.DATA_GOV_UNITS_CONFIRMED === "true";
  const priceMode: DataMode =
    realPricesActive || !input.context.demoMode ? "live" : "demo";

  switch (name) {
    case "get_mandi_prices": {
      const cropMeta = validateAllowedCrop(rawArgs.crop);
      if (!cropMeta) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Unknown crop or no mandi data" },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }
      const rawState = sanitizeShortString(rawArgs.state, 40);
      const rawDistrict = sanitizeShortString(rawArgs.district, 64);
      const loc = resolveStateDistrictFilter(
        rawState,
        rawDistrict,
        input.context.state,
        input.context.district
      );
      const mandi = rawDistrict
        ? rawDistrict.toLowerCase()
        : resolvePrimaryMandiId(loc.stateCode, loc.districtCode);

      if (!mandi && !loc.stateCode && !loc.districtCode) {
        return {
          toolName: name,
          response: {
            code: "MISSING_LOCATION",
            message: "Please set your state and district first.",
            crop: cropMeta.id,
          },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const [latestCard, nearbyCard] = await Promise.all([
        toolGetLatestPrice(
          cropMeta.id,
          mandi,
          priceMode,
          loc.stateCode,
          loc.districtCode
        ),
        toolGetNearbyMandis(cropMeta.id, loc.stateCode, loc.districtCode, priceMode),
      ]);

      if (!latestCard) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Abhi data nahi mila", crop: cropMeta.id },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const cards: ChatToolCard[] = [latestCard];
      if (nearbyCard && nearbyCard.items.length > 1) {
        cards.push(nearbyCard);
      }

      return {
        toolName: name,
        response: {
          crop: latestCard.crop,
          mandi: latestCard.mandi,
          modalPerQuintal: latestCard.modal,
          minPerQuintal: latestCard.min,
          maxPerQuintal: latestCard.max,
          unit: latestCard.unit,
          source: latestCard.source,
          fetchedAt: latestCard.fetchedAt,
          demo: latestCard.demo,
          nearbyMandis: nearbyCard?.items.slice(0, 3) ?? [],
        },
        cards,
        source: latestCard.source,
        fetchedAt: latestCard.fetchedAt,
        includeAdviceDisclaimer: true,
      };
    }

    case "get_price_trend": {
      const cropMeta = validateAllowedCrop(rawArgs.crop);
      if (!cropMeta) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Unknown crop" },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }
      const rawMarket = sanitizeShortString(rawArgs.market, 64);
      const rawDaysNum = Number(rawArgs.days);
      const days = Number.isFinite(rawDaysNum)
        ? Math.min(180, Math.max(7, Math.round(rawDaysNum)))
        : 30;
      const months = Math.max(1, Math.ceil(days / 30));
      const marketId = rawMarket
        ? rawMarket.toLowerCase()
        : resolvePrimaryMandiId(input.context.state, input.context.district);

      if (!marketId) {
        return {
          toolName: name,
          response: {
            code: "MISSING_LOCATION",
            message: "Please set your state and district first.",
            crop: cropMeta.id,
          },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const series =
        priceMode === "live"
          ? await queryMandiHistoryFromSupabaseOrStore(cropMeta.id, marketId, months)
          : await getHistory(cropMeta.id, marketId, months, "demo");

      if (!series || series.points.length === 0) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Abhi data nahi mila", crop: cropMeta.id },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const validPoints = series.points.filter(
        (p): p is { date: string; min: number | null; max: number | null; modal: number } =>
          p.modal !== null && Number.isFinite(p.modal)
      );
      if (validPoints.length === 0) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Abhi data nahi mila", crop: cropMeta.id },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const recentPoints = validPoints.slice(-days);
      const latestPt = recentPoints[recentPoints.length - 1];
      const msp = getMspForCrop(cropMeta.id);

      if (validPoints.length < 14) {
        return {
          toolName: name,
          response: {
            crop: cropMeta.id,
            mandi: series.mandi,
            daysAvailable: validPoints.length,
            notEnoughHistoryYet: true,
            message: "Not enough history yet",
            latestModalPerQuintal: latestPt.modal,
            latestDate: latestPt.date,
            mspPerQuintal: msp?.pricePerQuintal ?? null,
            source: series.source,
            fetchedAt: series.fetchedAt,
            demo: series.demo,
          },
          cards: [],
          source: series.source,
          fetchedAt: series.fetchedAt,
          includeAdviceDisclaimer: true,
        };
      }

      const fc = forecastSeries(series, 7);
      const lastDay = fc.days[fc.days.length - 1];
      const fcCard: ChatToolForecastCard = {
        kind: "forecast",
        crop: cropMeta.id,
        mandi: series.mandi,
        low: lastDay?.low ?? latestPt.modal,
        high: lastDay?.high ?? latestPt.modal,
        confidence: fc.confidence,
        reason: fc.reason,
        demo: fc.demo,
      };

      const avg = Math.round(
        recentPoints.reduce((s, p) => s + p.modal, 0) / recentPoints.length
      );
      return {
        toolName: name,
        response: {
          crop: cropMeta.id,
          mandi: series.mandi,
          daysAnalyzed: recentPoints.length,
          latestModalPerQuintal: latestPt.modal,
          latestDate: latestPt.date,
          averageModalPerQuintal: avg,
          forecastRangeLow: fcCard.low,
          forecastRangeHigh: fcCard.high,
          confidence: fc.confidence,
          reason: fc.reason,
          source: series.source,
          fetchedAt: series.fetchedAt,
          demo: series.demo,
        },
        cards: [fcCard],
        source: series.source,
        fetchedAt: series.fetchedAt,
        includeAdviceDisclaimer: true,
      };
    }

    case "get_msp": {
      const cropMeta = validateAllowedCrop(rawArgs.crop);
      if (!cropMeta) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Abhi data nahi mila" },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }
      const msp = getMspForCrop(cropMeta.id);
      if (!msp || msp.pricePerQuintal === null) {
        return {
          toolName: name,
          response: {
            code: "NO_DATA",
            crop: cropMeta.id,
            season: msp?.season ?? "N/A",
            source: msp?.source ?? "CACP / PIB",
            message: "Abhi data nahi mila",
          },
          cards: [],
          source: msp?.source ?? "CACP / PIB",
          includeAdviceDisclaimer: false,
        };
      }
      return {
        toolName: name,
        response: {
          crop: cropMeta.id,
          season: msp.season,
          pricePerQuintal: msp.pricePerQuintal,
          unit: "INR/quintal",
          source: msp.source,
          note: msp.note,
        },
        cards: [],
        source: msp.source,
        includeAdviceDisclaimer: false,
      };
    }

    case "get_weather": {
      const rawLat = rawArgs.lat;
      const rawLng = rawArgs.lng;
      const hasExplicitCoords =
        typeof rawLat === "number" &&
        Number.isFinite(rawLat) &&
        rawLat >= -90 &&
        rawLat <= 90 &&
        typeof rawLng === "number" &&
        Number.isFinite(rawLng) &&
        rawLng >= -180 &&
        rawLng <= 180;

      const rawState = sanitizeShortString(rawArgs.state, 40);
      const rawDistrict = sanitizeShortString(rawArgs.district, 64);
      const loc = resolveStateDistrictFilter(
        rawState,
        rawDistrict,
        input.context.state,
        input.context.district
      );

      if (
        !hasExplicitCoords &&
        !input.context.geoLocation &&
        !loc.stateCode &&
        !loc.districtCode
      ) {
        return {
          toolName: name,
          response: {
            code: "MISSING_LOCATION",
            message: "Please set your state and district first.",
          },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const fallbackCoords = input.context.geoLocation
        ? {
            lat: input.context.geoLocation.latitude,
            lon: input.context.geoLocation.longitude,
          }
        : getDistrictCoordinates(loc.stateCode, loc.districtCode);

      const lat = hasExplicitCoords ? rawLat : fallbackCoords.lat;
      const lon = hasExplicitCoords ? rawLng : fallbackCoords.lon;

      let normalized: NormalizedWeatherPayload | null = null;
      if (isRealPricesEnabled(input.context.demoMode) || input.context.demoMode) {
        normalized = await fetchLiveNormalizedOpenMeteo(lat, lon);
      }
      let demoFlag = false;
      let sourceLabel = "Open-Meteo";
      if (!normalized && input.context.demoMode) {
        const demoForecast = await getForecast(lat, lon, "demo");
        if (demoForecast) {
          normalized = normalizedFromDemoForecast(demoForecast);
          demoFlag = true;
          sourceLabel = demoForecast.source;
        }
      }

      if (!normalized || normalized.daily.length === 0) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Abhi data nahi mila" },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const activeToday = input.context.today ?? getToday();
      const activeSeason = input.context.season ?? getSeasonFor(activeToday).id;
      const todayDay = normalized.daily[0];
      const advice = buildWeatherAdvice({
        forecast: normalized,
        crop: input.context.crop || null,
        season: activeSeason,
      });
      const topAdvice = advice[0];
      const dict = (input.locale === "hi" ? hiDict : enDict) as unknown as Record<
        string,
        unknown
      >;

      const card: ChatToolWeatherCard = {
        kind: "weather",
        locationLabel: loc.districtCode || loc.stateCode || "GPS location",
        tempMinC: Math.round(todayDay.min ?? 0),
        tempMaxC: Math.round(todayDay.max ?? 0),
        rainProbPct: Math.round(todayDay.rainProbability ?? 0),
        windKmh: Math.round(
          todayDay.windMaxKmh ?? normalized.current.windKmph ?? 0
        ),
        adviceTitle: topAdvice
          ? resolveI18nTemplate(dict, topAdvice.titleKey, topAdvice.params)
          : "",
        adviceSource: "Open-Meteo forecast · rules v1",
        source: sourceLabel,
        fetchedAt: normalized.fetchedAt,
        demo: demoFlag,
      };

      return {
        toolName: name,
        response: {
          location: card.locationLabel,
          today: todayDay,
          next3Days: normalized.daily.slice(0, 3),
          adviceTitle: card.adviceTitle,
          adviceSource: card.adviceSource,
          source: sourceLabel,
          fetchedAt: normalized.fetchedAt,
          demo: demoFlag,
        },
        cards: [card],
        source: sourceLabel,
        fetchedAt: normalized.fetchedAt,
        includeAdviceDisclaimer: true,
      };
    }

    case "getFarmAdvice": {
      const VALID_TOPICS = new Set<string>([
        "spray",
        "fertilizer",
        "irrigation",
        "sowing",
        "field_work",
        "harvest",
        "frost",
        "heat",
        "wind",
        "disease",
        "storage",
        "overview",
      ]);
      const rawTopic = sanitizeShortString(rawArgs.topic, 32).toLowerCase();
      const topic = (
        VALID_TOPICS.has(rawTopic) ? rawTopic : "overview"
      ) as FarmAdviceTopic | "overview";

      const rawCropMeta = rawArgs.crop ? validateAllowedCrop(rawArgs.crop) : null;
      const rawLocation = sanitizeShortString(rawArgs.location, 64);
      const rawState = sanitizeShortString(rawArgs.state, 40);
      const rawDistrict = sanitizeShortString(rawArgs.district || rawLocation, 64);
      const loc = resolveStateDistrictFilter(
        rawState,
        rawDistrict,
        input.context.state,
        input.context.district
      );

      if (!input.context.geoLocation && !loc.stateCode && !loc.districtCode) {
        return {
          toolName: name,
          response: {
            status: "NEEDS_LOCATION",
            code: "MISSING_LOCATION",
            cards: [],
            updatedAt: null,
            source: "Open-Meteo",
            message: "Please set your state and district first.",
          },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const VALID_STAGES = new Set<string>([
        "sowing",
        "vegetative",
        "flowering",
        "grain-fill",
        "harvest",
      ]);
      const rawStage = sanitizeShortString(rawArgs.stage, 24).toLowerCase();
      const stage = VALID_STAGES.has(rawStage)
        ? (rawStage as FarmAdviceStage)
        : null;

      const activeToday = input.context.today ?? getToday();
      const activeSeason = input.context.season ?? getSeasonFor(activeToday).id;
      const adviceMode: DataMode = isRealPricesEnabled(input.context.demoMode)
        ? "live"
        : "demo";

      const result = await toolGetFarmAdvice({
        topic,
        crop: rawCropMeta?.id ?? (input.context.crop || null),
        state: loc.stateCode,
        district: loc.districtCode,
        mode: adviceMode,
        locale: input.locale,
        season: activeSeason,
        stage,
        geoLocation: input.context.geoLocation,
      });

      if (result.status === "NEEDS_LOCATION") {
        return {
          toolName: name,
          response: {
            status: "NEEDS_LOCATION",
            code: "MISSING_LOCATION",
            cards: [],
            updatedAt: null,
            source: "Open-Meteo",
          },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      if (result.status === "NO_DATA" || result.cards.length === 0) {
        return {
          toolName: name,
          response: {
            status: "NO_DATA",
            code: "NO_DATA",
            cards: [],
            updatedAt: null,
            source: "Open-Meteo",
            message: "Abhi data nahi mila",
          },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      return {
        toolName: name,
        response: {
          status: result.status,
          location: result.location,
          cards: result.cards,
          updatedAt: result.updatedAt,
          source: result.source,
        },
        cards: result.weatherCard ? [result.weatherCard] : [],
        source: result.source,
        fetchedAt: result.updatedAt ?? undefined,
        includeAdviceDisclaimer: true,
      };
    }

    case "compare_mandis": {
      const cropMeta = validateAllowedCrop(rawArgs.crop);
      if (!cropMeta) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Unknown crop" },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }
      const rawQty = Number(rawArgs.qty);
      const qty =
        Number.isFinite(rawQty) && rawQty > 0 && rawQty <= 10000 ? rawQty : 10;
      const rawCities = Array.isArray(rawArgs.cities)
        ? rawArgs.cities
            .slice(0, 4)
            .map((c) => sanitizeShortString(c, 40).toLowerCase())
            .filter(Boolean)
        : [];

      const seasonCost = input.context.diarySummary?.totalSpent ?? 0;

      const records: ReadonlyArray<PriceRecord> =
        priceMode === "live"
          ? (await fetchAgmarknetLive({ commodity: cropMeta.id })).records
          : await getLatestPricesForCrop(cropMeta.id, "demo");

      if (records.length === 0) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Abhi data nahi mila", crop: cropMeta.id },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const selectedRecords: PriceRecord[] = [];
      if (rawCities.length > 0) {
        for (const city of rawCities) {
          const hit = records.find(
            (r) =>
              r.mandi.toLowerCase() === city ||
              r.mandi.toLowerCase().includes(city)
          );
          if (hit && !selectedRecords.some((s) => s.mandi === hit.mandi)) {
            selectedRecords.push(hit);
          }
        }
      }

      const defaultMandi = resolvePrimaryMandiId(
        input.context.state,
        input.context.district
      );
      if (rawCities.length === 0 && !defaultMandi) {
        return {
          toolName: name,
          response: {
            code: "MISSING_LOCATION",
            message: "Please set your state and district first.",
            crop: cropMeta.id,
          },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }
      if (selectedRecords.length === 0) {
        const primary =
          records.find((r) => r.mandi.toLowerCase() === defaultMandi.toLowerCase()) ??
          records[0];
        if (primary) selectedRecords.push(primary);
        for (const r of records) {
          if (selectedRecords.length >= 2) break;
          if (!selectedRecords.some((s) => s.mandi === r.mandi)) {
            selectedRecords.push(r);
          }
        }
      } else if (selectedRecords.length === 1) {
        const other = records.find((r) => r.mandi !== selectedRecords[0].mandi);
        if (other) selectedRecords.push(other);
      }

      const computed = selectedRecords.map((rec, idx) => {
        const tripTransportTotal = idx === 0 ? 500 : 1200;
        const bd = breakdown({
          price: rec.modal,
          quantity: qty,
          commissionPct: 0.02,
          mandiFeePct: 0.01,
          shrinkagePct: 0.01,
          tripTransportTotal,
          loadingPerQtl: 20,
          otherSellingPerQtl: 0,
          seasonCost,
        });
        return { rec, bd, tripTransportTotal };
      });

      const first = computed[0];
      const second = computed[1] ?? null;
      const cmp = compareProfitBreakdowns(first.bd, second?.bd ?? null);
      const sug = suggestProfitChoice(first.bd, second?.bd ?? null);

      const profitCard: ChatToolProfitCard = {
        kind: "profit",
        crop: cropMeta.id,
        price: first.rec.modal,
        quantity: qty,
        netPerQuintal: first.bd.valid ? Math.round(first.bd.netPerQuintal) : 0,
        totalProfit: first.bd.valid ? Math.round(first.bd.profit) : 0,
      };

      const mandisCard: ChatToolMandisCard = {
        kind: "mandis",
        crop: cropMeta.id,
        items: computed.map(({ rec }) => ({
          mandi: rec.mandi,
          modal: rec.modal,
          source: rec.source,
          fetchedAt: rec.fetchedAt,
          demo: rec.demo,
        })),
      };

      return {
        toolName: name,
        response: {
          crop: cropMeta.id,
          quantityQtl: qty,
          seasonCostApplied: seasonCost,
          comparisons: computed.map(({ rec, bd, tripTransportTotal }) => ({
            mandi: rec.mandi,
            modalPerQuintal: rec.modal,
            assumedTransportRupees: tripTransportTotal,
            netPerQuintal: bd.valid ? Math.round(bd.netPerQuintal) : null,
            netRealisation: bd.valid ? Math.round(bd.netRealisation) : null,
            totalProfit: bd.valid ? Math.round(bd.profit) : null,
            profitMarginPct: bd.valid ? Number(bd.profitMarginPct.toFixed(1)) : null,
          })),
          comparisonSummary: cmp,
          suggestion: sug,
          source: first.rec.source,
          fetchedAt: first.rec.fetchedAt,
          demo: first.rec.demo,
        },
        cards: computed.length > 1 ? [profitCard, mandisCard] : [profitCard],
        source: first.rec.source,
        fetchedAt: first.rec.fetchedAt,
        includeAdviceDisclaimer: true,
      };
    }

    case "get_planner_risk": {
      const cropMeta = validateAllowedCrop(rawArgs.crop);
      if (!cropMeta) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Unknown crop" },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }
      const today = input.context.today ?? getToday();
      const rawSeason = sanitizeShortString(rawArgs.season, 16).toLowerCase();
      const planningSeason: SeasonType =
        rawSeason === "kharif" || rawSeason === "rabi" || rawSeason === "zaid"
          ? rawSeason
          : getNextSeason(today).id;

      const loc = resolveStateDistrictFilter(
        sanitizeShortString(rawArgs.state, 40),
        sanitizeShortString(rawArgs.district, 64),
        input.context.state,
        input.context.district
      );
      if (!loc.stateCode && !loc.districtCode) {
        return {
          toolName: name,
          response: {
            status: "NEEDS_LOCATION",
            code: "MISSING_LOCATION",
            message: "Aap kis district/mandi mein ho?",
            crop: cropMeta.id,
          },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }
      const stateCode = loc.stateCode;
      const districtCode = loc.districtCode;
      const mandiId = resolvePrimaryMandiId(stateCode, districtCode);
      const coords = input.context.geoLocation
        ? {
            lat: input.context.geoLocation.latitude,
            lon: input.context.geoLocation.longitude,
          }
        : getDistrictCoordinates(stateCode, districtCode);

      const [series, latestAll, liveWeather] = await Promise.all([
        priceMode === "live"
          ? queryMandiHistoryFromSupabaseOrStore(
              cropMeta.id,
              mandiId,
              PLANNER_CONFIG.marketSignal.historyMonthsToFetch
            )
          : getHistory(
              cropMeta.id,
              mandiId,
              PLANNER_CONFIG.marketSignal.historyMonthsToFetch,
              "demo"
            ),
        priceMode === "live"
          ? fetchAgmarknetLive({ commodity: cropMeta.id }).then((r) => r.records)
          : getLatestPricesForCrop(cropMeta.id, "demo"),
        fetchLiveOpenMeteoForecast(coords.lat, coords.lon),
      ]);

      const output = evaluateSeasonPlan(
        {
          today,
          planningSeason,
          state: stateCode,
          district: districtCode,
          area: 3,
          unit: "acre",
          water: "mixed",
          riskPreference: "balanced",
          crops: [{ cropId: cropMeta.id }],
        },
        {
          weatherForecast: liveWeather,
          byCropId: {
            [cropMeta.id]: {
              crop: cropMeta,
              series,
              msp: getMspForCrop(cropMeta.id),
              reportingMandisCount30d: latestAll.length > 0 ? latestAll.length : null,
              yieldReference: getYieldReference(cropMeta.id, stateCode, districtCode),
            },
          },
        }
      );

      const cropRes = output.crops[0];
      if (!cropRes) {
        return {
          toolName: name,
          response: { code: "NO_DATA", message: "Abhi data nahi mila" },
          cards: [],
          includeAdviceDisclaimer: false,
        };
      }

      const scoredCount = cropRes.risk.categories.filter((c) => c.score !== null).length;
      const sourceText = [
        cropRes.priceSource ?? series?.source,
        liveWeather ? "Open-Meteo" : null,
      ]
        .filter(Boolean)
        .join(" + ");

      return {
        toolName: name,
        response: {
          crop: cropRes.cropId,
          season: output.planningSeasonLabel,
          overallRiskScore: cropRes.risk.overall,
          riskBand: cropRes.risk.band,
          scoredFactorsCount: scoredCount,
          totalFactorsCount: cropRes.risk.categories.length,
          coveragePct: Math.round(cropRes.risk.coveragePct),
          categories: cropRes.risk.categories.map((c) => ({
            id: c.id,
            score: c.score,
            band: c.band,
            basis: c.basis,
            reason: c.reason,
          })),
          marketRangePerQuintal: cropRes.market.range,
          marketConfidence: cropRes.market.confidence,
          marketReason: cropRes.market.reason,
          timeline: cropRes.timeline,
          source: sourceText || "Season Planner engine",
          fetchedAt: cropRes.priceFetchedAt ?? liveWeather?.fetchedAt ?? today,
          demo: output.demo,
        },
        cards: [],
        source: sourceText || "Season Planner",
        fetchedAt: cropRes.priceFetchedAt ?? liveWeather?.fetchedAt ?? today,
        includeAdviceDisclaimer: true,
      };
    }

    case "search_warehouses": {
      const rawState = sanitizeShortString(rawArgs.state, 40);
      const rawDistrict = sanitizeShortString(rawArgs.district, 64);
      const loc = resolveStateDistrictFilter(
        rawState,
        rawDistrict,
        input.context.state,
        input.context.district
      );

      const loaded = await loadWarehousesServer({
        state: loc.stateCode || undefined,
        district: rawDistrict ? loc.districtCode || rawDistrict : undefined,
      });

      if (loaded.items.length === 0) {
        return {
          toolName: name,
          response: {
            code: "NO_DATA",
            message: "Verified warehouse list abhi add nahi hui",
            source: "WDRA Directory",
          },
          cards: [],
          source: "WDRA Directory",
          includeAdviceDisclaimer: false,
        };
      }

      return {
        toolName: name,
        response: {
          warehouses: loaded.items.slice(0, 5),
          source: loaded.items[0]?.source ?? "WDRA Official CSV",
          fetchedAt: loaded.lastLoadedAt ?? loaded.items[0]?.fetchedAt,
          demo: false,
        },
        cards: [],
        source: loaded.items[0]?.source ?? "WDRA Official CSV",
        fetchedAt: loaded.lastLoadedAt ?? loaded.items[0]?.fetchedAt,
        includeAdviceDisclaimer: true,
      };
    }

    default:
      return {
        toolName: name,
        response: { code: "UNKNOWN_TOOL", message: "Abhi data nahi mila" },
        cards: [],
        includeAdviceDisclaimer: false,
      };
  }
}
