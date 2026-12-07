import cropWeatherNotesJson from "@/data/crop-weather-notes.json";
import { getCropById, resolveCropId } from "@/lib/data/crops";
import { getSeasonFor, getToday } from "@/lib/season";
import type { SeasonType } from "@/lib/types";
import type {
  NormalizedWeatherDay,
  NormalizedWeatherHourlyPoint,
  NormalizedWeatherPayload,
} from "@/lib/open-meteo";
import { WEATHER_ADVICE_THRESHOLDS } from "./thresholds";

export type FarmAdviceTopic =
  | "spray"
  | "fertilizer"
  | "irrigation"
  | "sowing"
  | "field_work"
  | "harvest"
  | "frost"
  | "heat"
  | "wind"
  | "disease"
  | "storage";

export type FarmAdviceStage =
  | "sowing"
  | "vegetative"
  | "flowering"
  | "grain-fill"
  | "harvest";

export type FarmAdviceVerdict =
  | "DO_NOW"
  | "GOOD_WINDOW"
  | "WAIT"
  | "AVOID"
  | "WATCH";

export type FarmAdviceIconName = FarmAdviceTopic;

export interface BestSprayWindow {
  from: string;
  to: string;
  dateIso: string;
  dayLabel: string;
  fromHour: string;
  toHour: string;
}

export interface FarmAdviceCard {
  id: string;
  category: FarmAdviceTopic;
  verdict: FarmAdviceVerdict;
  priority: 1 | 2 | 3;
  isWarning: boolean;
  titleKey: string;
  reasonKey: string;
  params: Record<string, string | number>;
  bestWindow?: BestSprayWindow;
  cropNote?: {
    en: string;
    hi: string;
  };
  actionHref?: string;
  icon: FarmAdviceIconName;
  rulesVersion: string;
}

export interface BuildWeatherAdviceInput {
  forecast: NormalizedWeatherPayload | null | undefined;
  crop?: string | null;
  stage?: FarmAdviceStage | null;
  season?: SeasonType;
  now?: Date;
}

interface CropWeatherNoteEntry {
  seasons?: string[];
  frostSensitiveStages?: string[];
  heatSensitiveStages?: string[];
  humidDiseaseNoteEn?: string;
  humidDiseaseNoteHi?: string;
  rainToleranceNoteEn?: string;
  rainToleranceNoteHi?: string;
}

const CROP_NOTES_TABLE = (
  cropWeatherNotesJson as { crops?: Record<string, CropWeatherNoteEntry> }
).crops ?? {};

const CATEGORY_TIE_ORDER: Record<FarmAdviceTopic, number> = {
  frost: 1,
  heat: 2,
  wind: 3,
  spray: 4,
  irrigation: 5,
  fertilizer: 6,
  disease: 7,
  harvest: 8,
  sowing: 9,
  field_work: 10,
  storage: 11,
};

function roundNum(val: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/**
 * Formats YYYY-MM-DD in Asia/Kolkata calendar display (e.g. "Tue 8 Dec").
 */
export function formatIstDayShort(isoDate: string): string {
  const safeIso = isoDate.slice(0, 10);
  const dt = new Date(`${safeIso}T12:00:00+05:30`);
  if (Number.isNaN(dt.getTime())) return safeIso;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(dt);
}

/**
 * Formats an ISO timestamp into IST clock time like "09:30 AM IST".
 */
export function formatIstClock(isoOrNow: string | Date): string {
  const dt = typeof isoOrNow === "string" ? new Date(isoOrNow) : isoOrNow;
  if (Number.isNaN(dt.getTime())) return String(isoOrNow);
  const clock = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dt);
  return `${clock} IST`;
}

function getHourFromIso(iso: string): number {
  const m = iso.match(/T(\d{2}):(\d{2})/);
  if (m) return Number(m[1]);
  return 0;
}

function addHoursLabel(startHour: number, delta: number): string {
  const hr = (startHour + delta) % 24;
  return `${String(hr).padStart(2, "0")}:00`;
}

function findBestSprayWindow(
  hourly: ReadonlyArray<NormalizedWeatherHourlyPoint>
): BestSprayWindow | undefined {
  const cfg = WEATHER_ADVICE_THRESHOLDS.spray;
  const horizon = hourly.slice(0, cfg.lookaheadHours);
  if (horizon.length < cfg.windowDurationHours) return undefined;

  const allowedHours = new Set<number>([
    ...cfg.morningHours,
    ...cfg.eveningHours,
  ]);

  let bestScore = Number.POSITIVE_INFINITY;
  let bestStartIdx = -1;

  for (let i = 0; i <= horizon.length - cfg.windowDurationHours; i += 1) {
    const startHour = getHourFromIso(horizon[i].time);
    if (!allowedHours.has(startHour)) continue;

    let valid = true;
    let windSum = 0;
    let rainProbSum = 0;

    for (let k = 0; k < cfg.windowDurationHours; k += 1) {
      const slot = horizon[i + k];
      if (!slot) {
        valid = false;
        break;
      }
      const wind = slot.windKmh;
      const gust = slot.gustKmh;
      const rainProb = slot.rainProbPct;
      const rainMm = slot.rainMm;
      const tempC = slot.tempC;

      if (
        wind === null ||
        rainProb === null ||
        tempC === null ||
        wind > cfg.maxWindowWindKmh ||
        (gust !== null && gust >= cfg.avoidGustsKmh) ||
        rainProb > cfg.maxWindowRainProbPct ||
        (rainMm !== null && rainMm >= 0.2) ||
        tempC > cfg.maxWindowTempC
      ) {
        valid = false;
        break;
      }
      windSum += wind;
      rainProbSum += rainProb;
    }

    if (!valid) continue;

    // Require dry conditions for 6h after the start/end of the spray window
    const afterEnd = Math.min(
      hourly.length,
      i + cfg.windowDurationHours + cfg.dryHoursAfterWindow
    );
    for (let j = i + cfg.windowDurationHours; j < afterEnd; j += 1) {
      const follow = hourly[j];
      if (
        (follow.rainMm !== null && follow.rainMm >= 0.3) ||
        (follow.rainProbPct !== null && follow.rainProbPct >= 35)
      ) {
        valid = false;
        break;
      }
    }
    if (!valid) continue;

    // Prefer earlier clean slots with lower wind and lower rain probability
    const score = i * 0.5 + windSum + rainProbSum * 0.4;
    if (score < bestScore) {
      bestScore = score;
      bestStartIdx = i;
    }
  }

  if (bestStartIdx < 0) return undefined;

  const startSlot = horizon[bestStartIdx];
  const dateIso = startSlot.time.slice(0, 10);
  const startHr = getHourFromIso(startSlot.time);
  const fromHour = `${String(startHr).padStart(2, "0")}:00`;
  const toHour = addHoursLabel(startHr, cfg.windowDurationHours);
  const dayLabel = formatIstDayShort(dateIso);

  return {
    from: `${dayLabel} ${fromHour} IST`,
    to: `${toHour} IST`,
    dateIso,
    dayLabel,
    fromHour,
    toHour,
  };
}

function normalizeResolvedCrop(cropRaw?: string | null): {
  cropId: string | null;
  cropEn: string;
  cropHi: string;
  note: CropWeatherNoteEntry | null;
} {
  const clean = (cropRaw ?? "").trim().toLowerCase();
  if (!clean || clean === "all" || clean === "all crops") {
    return { cropId: null, cropEn: "All crops", cropHi: "सभी फसलें", note: null };
  }
  const id = resolveCropId(clean);
  const matched = getCropById(id);
  const cropId = matched?.id ?? id;
  const noteKey = cropId === "chana" ? "chickpea" : cropId;
  const note = CROP_NOTES_TABLE[noteKey] ?? null;
  return {
    cropId,
    cropEn: matched?.nameEn ?? cropId,
    cropHi: matched?.nameHi ?? cropId,
    note,
  };
}

function getWindSpeedForDay(
  day: NormalizedWeatherDay,
  idx: number,
  currentWind: number | null
): number {
  if (typeof day.windMaxKmh === "number") return roundNum(day.windMaxKmh, 0);
  if (idx === 0 && typeof currentWind === "number") return roundNum(currentWind, 0);
  return 0;
}

function getGustSpeedForDay(
  day: NormalizedWeatherDay,
  idx: number,
  currentGust: number | null,
  currentWind: number | null
): number {
  if (typeof day.windGustsMaxKmh === "number") {
    return roundNum(day.windGustsMaxKmh, 0);
  }
  if (idx === 0 && typeof currentGust === "number") {
    return roundNum(currentGust, 0);
  }
  return getWindSpeedForDay(day, idx, currentWind);
}

function computeDiseaseWetHoursStreak(
  hourly: ReadonlyArray<NormalizedWeatherHourlyPoint>
): {
  hasHumidityData: boolean;
  maxStreak: number;
  maxHumidity: number;
} {
  const cfg = WEATHER_ADVICE_THRESHOLDS.disease;
  const humidityPoints = hourly.filter((h) => h.humidityPct !== null);
  if (humidityPoints.length === 0) {
    return { hasHumidityData: false, maxStreak: 0, maxHumidity: 0 };
  }

  let currentStreak = 0;
  let maxStreak = 0;
  let maxHumidity = 0;

  for (const h of hourly) {
    const hum = h.humidityPct;
    const temp = h.tempC;
    if (hum !== null && hum > maxHumidity) maxHumidity = hum;

    const humMatch = hum !== null && hum >= cfg.highHumidityPct;
    const tempMatch =
      temp === null || (temp >= cfg.minTempC && temp <= cfg.maxTempC);

    if (humMatch && tempMatch) {
      currentStreak += 1;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }

  return {
    hasHumidityData: true,
    maxStreak,
    maxHumidity: roundNum(maxHumidity, 0),
  };
}

/**
 * Computes deterministic, transparent weather advice cards from an Open-Meteo
 * NormalizedWeatherPayload. Zero AI calls, zero network calls.
 */
export function buildWeatherAdvice(
  input: BuildWeatherAdviceInput
): ReadonlyArray<FarmAdviceCard> {
  const { forecast } = input;
  if (!forecast || !Array.isArray(forecast.daily)) {
    return [];
  }
  const daily = forecast.daily;
  if (daily.length === 0) return [];

  const hourly = forecast.hourly ?? [];
  const todayDay = daily[0];
  const tomorrowDay = daily[1] ?? todayDay;
  const todayDate = getToday({ search: "" });
  const activeSeason = input.season ?? getSeasonFor(todayDate).id;
  const { cropId, note: cropNoteEntry } = normalizeResolvedCrop(input.crop);
  const activeStage = input.stage ?? null;
  const rulesVersion = WEATHER_ADVICE_THRESHOLDS.rulesVersion;

  const cards: FarmAdviceCard[] = [];

  // Shared 48h & 72h summaries from real forecast fields only
  const days2 = daily.slice(0, 2);
  const days3 = daily.slice(0, 3);
  const todayLabel = formatIstDayShort(todayDay.date);
  const tomorrowLabel = formatIstDayShort(tomorrowDay.date);

  const rainNext24Mm = roundNum(todayDay.rainMm ?? 0, 1);
  const rainNext24Prob = roundNum(todayDay.rainProbability ?? 0, 0);
  const rainNext48Mm = roundNum(
    days2.reduce((sum, d) => sum + (d.rainMm ?? 0), 0),
    1
  );
  const rainNext48Prob = Math.max(
    ...days2.map((d) => roundNum(d.rainProbability ?? 0, 0))
  );
  const rainNext72Mm = roundNum(
    days3.reduce((sum, d) => sum + (d.rainMm ?? 0), 0),
    1
  );

  const windToday = getWindSpeedForDay(
    todayDay,
    0,
    forecast.current.windKmph
  );
  const gustNext24 = Math.max(
    getGustSpeedForDay(
      todayDay,
      0,
      forecast.current.gustKmph ?? null,
      forecast.current.windKmph
    ),
    ...hourly
      .slice(0, 24)
      .map((h) => h.gustKmh ?? h.windKmh ?? 0)
  );
  const gustNext72 = Math.max(
    ...days3.map((d, idx) =>
      getGustSpeedForDay(
        d,
        idx,
        forecast.current.gustKmph ?? null,
        forecast.current.windKmph
      )
    ),
    ...hourly.map((h) => h.gustKmh ?? h.windKmh ?? 0)
  );

  const minTemp72List = days3
    .map((d) => d.min)
    .filter((v): v is number => typeof v === "number");
  const minTemp72 =
    minTemp72List.length > 0 ? roundNum(Math.min(...minTemp72List), 1) : 15;
  const coldestDayObj =
    days3.find((d) => d.min !== null && roundNum(d.min, 1) === minTemp72) ??
    todayDay;
  const coldestDayLabel = formatIstDayShort(coldestDayObj.date);

  const maxTemp72List = days3
    .map((d) => d.max)
    .filter((v): v is number => typeof v === "number");
  const maxTemp72 =
    maxTemp72List.length > 0 ? roundNum(Math.max(...maxTemp72List), 1) : 28;
  const hottestDayObj =
    days3.find((d) => d.max !== null && roundNum(d.max, 1) === maxTemp72) ??
    todayDay;
  const hottestDayLabel = formatIstDayShort(hottestDayObj.date);

  // 1. SPRAY (pesticide/fungicide timing only; no products, no doses)
  const spCfg = WEATHER_ADVICE_THRESHOLDS.spray;
  const sprayHourly24RainProb =
    hourly.length > 0
      ? Math.max(
          rainNext24Prob,
          ...hourly.slice(0, 24).map((h) => h.rainProbPct ?? 0)
        )
      : rainNext24Prob;
  const sprayHourly24RainMm =
    hourly.length > 0
      ? roundNum(
          Math.max(
            rainNext24Mm,
            hourly
              .slice(0, 24)
              .reduce((acc, h) => acc + (h.rainMm ?? 0), 0)
          ),
          1
        )
      : rainNext24Mm;
  const sprayAvoid =
    sprayHourly24RainProb >= spCfg.avoidNext24hRainProbPct ||
    sprayHourly24RainMm >= spCfg.avoidNext24hRainMm ||
    gustNext24 >= spCfg.avoidGustsKmh;
  const bestSprayWindow = findBestSprayWindow(hourly);

  if (sprayAvoid) {
    cards.push({
      id: "advice-spray",
      category: "spray",
      verdict: "AVOID",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.sprayAvoid",
      reasonKey: bestSprayWindow
        ? "weatherPage.adviceEngine.reasons.sprayAvoidWithNext"
        : "weatherPage.adviceEngine.reasons.sprayAvoid",
      params: {
        day: todayLabel,
        rainProb: roundNum(sprayHourly24RainProb, 0),
        rainMm: sprayHourly24RainMm,
        gusts: roundNum(gustNext24, 0),
        windowFrom: bestSprayWindow?.from ?? "",
        windowTo: bestSprayWindow?.to ?? "",
      },
      bestWindow: bestSprayWindow,
      icon: "spray",
      rulesVersion,
    });
  } else if (bestSprayWindow) {
    const startSlot = hourly.find((h) =>
      h.time.endsWith(bestSprayWindow.fromHour) && h.time.startsWith(bestSprayWindow.dateIso)
    );
    cards.push({
      id: "advice-spray",
      category: "spray",
      verdict: "GOOD_WINDOW",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.sprayGood",
      reasonKey: "weatherPage.adviceEngine.reasons.sprayGoodWindow",
      params: {
        day: bestSprayWindow.dayLabel,
        windowFrom: bestSprayWindow.from,
        windowTo: bestSprayWindow.to,
        wind: roundNum(startSlot?.windKmh ?? windToday, 0),
        rainProb: roundNum(startSlot?.rainProbPct ?? rainNext24Prob, 0),
        temp: roundNum(startSlot?.tempC ?? todayDay.max ?? 24, 0),
      },
      bestWindow: bestSprayWindow,
      icon: "spray",
      rulesVersion,
    });
  } else {
    const dryCalmDaily =
      rainNext24Prob <= spCfg.maxWindowRainProbPct &&
      rainNext24Mm < 1 &&
      windToday <= spCfg.maxWindowWindKmh &&
      (todayDay.max ?? 0) <= spCfg.maxWindowTempC;
    cards.push({
      id: "advice-spray",
      category: "spray",
      verdict: dryCalmDaily ? "GOOD_WINDOW" : "WAIT",
      priority: dryCalmDaily ? 2 : 3,
      isWarning: false,
      titleKey: dryCalmDaily
        ? "weatherPage.adviceEngine.titles.sprayGood"
        : "weatherPage.adviceEngine.titles.sprayWait",
      reasonKey: dryCalmDaily
        ? "weatherPage.adviceEngine.reasons.sprayDailyGood"
        : "weatherPage.adviceEngine.reasons.sprayWait",
      params: {
        day: todayLabel,
        wind: windToday,
        rainProb: rainNext24Prob,
        temp: roundNum(todayDay.max ?? 25, 0),
      },
      icon: "spray",
      rulesVersion,
    });
  }

  // 2. FERTILIZER (top-dressing timing only; no quantities)
  const ftCfg = WEATHER_ADVICE_THRESHOLDS.fertilizer;
  const maxTemp48 = Math.max(
    todayDay.max ?? 25,
    tomorrowDay.max ?? 25
  );
  const soilMoisturePoints = hourly
    .slice(0, 12)
    .map((h) => h.soilMoisture0To1cm)
    .filter((v): v is number => typeof v === "number");
  const avgSoilMoisture =
    soilMoisturePoints.length > 0
      ? roundNum(
          soilMoisturePoints.reduce((a, b) => a + b, 0) /
            soilMoisturePoints.length,
          2
        )
      : null;
  const isWaterlogged =
    (avgSoilMoisture !== null &&
      avgSoilMoisture >= ftCfg.waterloggedSoilMoisture) ||
    rainNext24Mm >= ftCfg.wetFieldRainMm;

  if (rainNext48Mm >= ftCfg.avoidNext48hRainMm) {
    cards.push({
      id: "advice-fertilizer",
      category: "fertilizer",
      verdict: "AVOID",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.fertilizerAvoidRain",
      reasonKey: "weatherPage.adviceEngine.reasons.fertilizerAvoidRain",
      params: {
        day: tomorrowLabel,
        rainMm: rainNext48Mm,
        rainProb: rainNext48Prob,
      },
      icon: "fertilizer",
      rulesVersion,
    });
  } else if (maxTemp48 >= ftCfg.avoidMaxTempC) {
    cards.push({
      id: "advice-fertilizer",
      category: "fertilizer",
      verdict: "AVOID",
      priority: 2,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.fertilizerAvoidHeat",
      reasonKey: "weatherPage.adviceEngine.reasons.fertilizerAvoidHeat",
      params: {
        day: hottestDayLabel,
        temp: roundNum(maxTemp48, 0),
      },
      icon: "fertilizer",
      rulesVersion,
    });
  } else if (isWaterlogged) {
    cards.push({
      id: "advice-fertilizer",
      category: "fertilizer",
      verdict: "WAIT",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.fertilizerWaitWet",
      reasonKey: "weatherPage.adviceEngine.reasons.fertilizerWaitWet",
      params: {
        day: todayLabel,
        rainMm: rainNext24Mm,
      },
      icon: "fertilizer",
      rulesVersion,
    });
  } else if (
    rainNext48Mm >= ftCfg.lightRainMinMm &&
    rainNext48Mm < ftCfg.lightRainMaxMm
  ) {
    cards.push({
      id: "advice-fertilizer",
      category: "fertilizer",
      verdict: "GOOD_WINDOW",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.fertilizerGood",
      reasonKey: "weatherPage.adviceEngine.reasons.fertilizerLightRain",
      params: {
        day: todayLabel,
        rainMm: rainNext48Mm,
        temp: roundNum(todayDay.max ?? 24, 0),
      },
      icon: "fertilizer",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-fertilizer",
      category: "fertilizer",
      verdict: "GOOD_WINDOW",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.fertilizerGood",
      reasonKey: "weatherPage.adviceEngine.reasons.fertilizerDry",
      params: {
        day: todayLabel,
        rainMm: rainNext48Mm,
        temp: roundNum(todayDay.max ?? 24, 0),
      },
      icon: "fertilizer",
      rulesVersion,
    });
  }

  // 3. IRRIGATION (rain next 48h + optional 3-day ET0 + optional soil moisture + frost tip)
  const irCfg = WEATHER_ADVICE_THRESHOLDS.irrigation;
  const frCfg = WEATHER_ADVICE_THRESHOLDS.frost;
  const et0Vals = days3
    .map((d) => d.et0Mm)
    .filter((v): v is number => typeof v === "number");
  const et0_3d =
    et0Vals.length > 0
      ? roundNum(
          et0Vals.reduce((a, b) => a + b, 0),
          1
        )
      : null;

  if (rainNext48Mm >= irCfg.skipRainNext48hMm || rainNext48Prob >= 65) {
    cards.push({
      id: "advice-irrigation",
      category: "irrigation",
      verdict: "WAIT",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.irrigationSkip",
      reasonKey: "weatherPage.adviceEngine.reasons.irrigationSkip",
      params: {
        day: tomorrowLabel,
        rainMm: rainNext48Mm,
        rainProb: rainNext48Prob,
      },
      icon: "irrigation",
      rulesVersion,
    });
  } else if (minTemp72 <= frCfg.watchTempC) {
    cards.push({
      id: "advice-irrigation",
      category: "irrigation",
      verdict: "DO_NOW",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.irrigationFrost",
      reasonKey: "weatherPage.adviceEngine.reasons.irrigationFrost",
      params: {
        day: coldestDayLabel,
        minTemp: minTemp72,
      },
      icon: "irrigation",
      rulesVersion,
    });
  } else if (et0_3d !== null && et0_3d >= irCfg.high3DayEt0Mm) {
    cards.push({
      id: "advice-irrigation",
      category: "irrigation",
      verdict: "DO_NOW",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.irrigationNeeded",
      reasonKey:
        avgSoilMoisture !== null
          ? "weatherPage.adviceEngine.reasons.irrigationEt0Soil"
          : "weatherPage.adviceEngine.reasons.irrigationEt0",
      params: {
        day: todayLabel,
        et0: et0_3d,
        rainMm: rainNext48Mm,
        soil: avgSoilMoisture ?? 0,
      },
      icon: "irrigation",
      rulesVersion,
    });
  } else if (
    avgSoilMoisture !== null &&
    avgSoilMoisture <= irCfg.drySoilMoisture
  ) {
    cards.push({
      id: "advice-irrigation",
      category: "irrigation",
      verdict: "DO_NOW",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.irrigationNeeded",
      reasonKey: "weatherPage.adviceEngine.reasons.irrigationSoilDry",
      params: {
        day: todayLabel,
        soil: avgSoilMoisture,
        rainMm: rainNext48Mm,
      },
      icon: "irrigation",
      rulesVersion,
    });
  } else if ((todayDay.max ?? 0) >= irCfg.warmFallbackTempC && rainNext48Mm < 2) {
    cards.push({
      id: "advice-irrigation",
      category: "irrigation",
      verdict: "DO_NOW",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.irrigationNeeded",
      reasonKey: "weatherPage.adviceEngine.reasons.irrigationWarmDry",
      params: {
        day: hottestDayLabel,
        temp: roundNum(maxTemp72, 0),
        rainMm: rainNext48Mm,
      },
      icon: "irrigation",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-irrigation",
      category: "irrigation",
      verdict: "GOOD_WINDOW",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.irrigationCheck",
      reasonKey: "weatherPage.adviceEngine.reasons.irrigationCheck",
      params: {
        day: todayLabel,
        rainMm: rainNext48Mm,
        temp: roundNum(todayDay.max ?? 24, 0),
      },
      icon: "irrigation",
      rulesVersion,
    });
  }

  // 4. SOWING / TRANSPLANTING (IST season + temp + rain next 3 days)
  const swCfg = WEATHER_ADVICE_THRESHOLDS.sowing;
  const heavyRainDay = days3.find((d) => (d.rainMm ?? 0) >= swCfg.heavyRainMm);
  if (heavyRainDay) {
    cards.push({
      id: "advice-sowing",
      category: "sowing",
      verdict: "WAIT",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.sowingDelayRain",
      reasonKey: "weatherPage.adviceEngine.reasons.sowingDelayRain",
      params: {
        day: formatIstDayShort(heavyRainDay.date),
        rainMm: roundNum(heavyRainDay.rainMm ?? 0, 1),
        season: activeSeason.toUpperCase(),
      },
      icon: "sowing",
      rulesVersion,
    });
  } else if (minTemp72 <= swCfg.frostRiskTempC) {
    cards.push({
      id: "advice-sowing",
      category: "sowing",
      verdict: "WAIT",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.sowingDelayCold",
      reasonKey: "weatherPage.adviceEngine.reasons.sowingDelayCold",
      params: {
        day: coldestDayLabel,
        minTemp: minTemp72,
        season: activeSeason.toUpperCase(),
      },
      icon: "sowing",
      rulesVersion,
    });
  } else if (maxTemp72 >= swCfg.heatRiskTempC) {
    cards.push({
      id: "advice-sowing",
      category: "sowing",
      verdict: "WATCH",
      priority: 2,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.sowingHeatWatch",
      reasonKey: "weatherPage.adviceEngine.reasons.sowingHeatWatch",
      params: {
        day: hottestDayLabel,
        maxTemp: roundNum(maxTemp72, 0),
        season: activeSeason.toUpperCase(),
      },
      icon: "sowing",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-sowing",
      category: "sowing",
      verdict: "GOOD_WINDOW",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.sowingGood",
      reasonKey: "weatherPage.adviceEngine.reasons.sowingGood",
      params: {
        day: todayLabel,
        minTemp: roundNum(minTemp72, 0),
        maxTemp: roundNum(maxTemp72, 0),
        rainMm: rainNext72Mm,
        season: activeSeason.toUpperCase(),
      },
      icon: "sowing",
      rulesVersion,
    });
  }

  // 5. WEEDING & FIELD WORK
  const fwCfg = WEATHER_ADVICE_THRESHOLDS.fieldWork;
  const rainTodayOrTomorrow =
    rainNext24Mm >= fwCfg.wetRainMm ||
    rainNext24Prob >= fwCfg.wetRainProbPct ||
    (tomorrowDay.rainMm ?? 0) >= fwCfg.wetRainMm ||
    (tomorrowDay.rainProbability ?? 0) >= fwCfg.wetRainProbPct;

  if (gustNext24 >= fwCfg.unsafeGustsKmh) {
    cards.push({
      id: "advice-field-work",
      category: "field_work",
      verdict: "AVOID",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.fieldWorkAvoidWind",
      reasonKey: "weatherPage.adviceEngine.reasons.fieldWorkAvoidWind",
      params: {
        day: todayLabel,
        gusts: roundNum(gustNext24, 0),
      },
      icon: "field_work",
      rulesVersion,
    });
  } else if (rainTodayOrTomorrow) {
    const wetDay =
      (tomorrowDay.rainMm ?? 0) >= rainNext24Mm ? tomorrowDay : todayDay;
    cards.push({
      id: "advice-field-work",
      category: "field_work",
      verdict: "WAIT",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.fieldWorkWaitRain",
      reasonKey: "weatherPage.adviceEngine.reasons.fieldWorkWaitRain",
      params: {
        day: formatIstDayShort(wetDay.date),
        rainMm: roundNum(wetDay.rainMm ?? 0, 1),
        rainProb: roundNum(wetDay.rainProbability ?? 0, 0),
      },
      icon: "field_work",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-field-work",
      category: "field_work",
      verdict: "GOOD_WINDOW",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.fieldWorkGood",
      reasonKey: "weatherPage.adviceEngine.reasons.fieldWorkGood",
      params: {
        day: todayLabel,
        maxTemp: roundNum(todayDay.max ?? 26, 0),
        wind: windToday,
        rainProb: rainNext24Prob,
      },
      icon: "field_work",
      rulesVersion,
    });
  }

  // 6. HARVEST & DRYING (>= 2 consecutive dry days with prob <= 20% and rain < 0.5 mm)
  const hvCfg = WEATHER_ADVICE_THRESHOLDS.harvest;
  const nearRainForHarvest =
    rainNext24Mm >= 2 ||
    rainNext24Prob >= 40 ||
    (tomorrowDay.rainMm ?? 0) >= 2 ||
    (tomorrowDay.rainProbability ?? 0) >= 40;

  let dryPairIdx = -1;
  for (let i = 0; i < Math.min(daily.length - 1, 5); i += 1) {
    const d1 = daily[i];
    const d2 = daily[i + 1];
    const d1Dry =
      (d1.rainProbability ?? 0) <= hvCfg.maxDryDayRainProbPct &&
      (d1.rainMm ?? 0) <= hvCfg.maxDryDayRainMm;
    const d2Dry =
      (d2.rainProbability ?? 0) <= hvCfg.maxDryDayRainProbPct &&
      (d2.rainMm ?? 0) <= hvCfg.maxDryDayRainMm;
    if (d1Dry && d2Dry) {
      dryPairIdx = i;
      break;
    }
  }

  const cottonRainNote =
    cropId === "cotton" && cropNoteEntry?.rainToleranceNoteEn
      ? {
          en: cropNoteEntry.rainToleranceNoteEn,
          hi: cropNoteEntry.rainToleranceNoteHi ?? "",
        }
      : undefined;

  if (nearRainForHarvest) {
    const wetHarvestDay =
      (tomorrowDay.rainMm ?? 0) >= rainNext24Mm ? tomorrowDay : todayDay;
    cards.push({
      id: "advice-harvest",
      category: "harvest",
      verdict: "AVOID",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.harvestAvoid",
      reasonKey: "weatherPage.adviceEngine.reasons.harvestAvoid",
      params: {
        day: formatIstDayShort(wetHarvestDay.date),
        rainMm: roundNum(wetHarvestDay.rainMm ?? 0, 1),
        rainProb: roundNum(wetHarvestDay.rainProbability ?? 0, 0),
      },
      cropNote: cottonRainNote,
      icon: "harvest",
      rulesVersion,
    });
  } else if (dryPairIdx === 0) {
    const d1 = daily[0];
    const d2 = daily[1];
    const maxDryProb = Math.max(
      roundNum(d1.rainProbability ?? 0, 0),
      roundNum(d2.rainProbability ?? 0, 0)
    );
    cards.push({
      id: "advice-harvest",
      category: "harvest",
      verdict: "GOOD_WINDOW",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.harvestGood",
      reasonKey: "weatherPage.adviceEngine.reasons.harvestGood",
      params: {
        dayFrom: formatIstDayShort(d1.date),
        dayTo: formatIstDayShort(d2.date),
        rainProb: maxDryProb,
      },
      cropNote: cottonRainNote,
      icon: "harvest",
      rulesVersion,
    });
  } else if (dryPairIdx > 0) {
    cards.push({
      id: "advice-harvest",
      category: "harvest",
      verdict: "WAIT",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.harvestWaitWindow",
      reasonKey: "weatherPage.adviceEngine.reasons.harvestWaitWindow",
      params: {
        dayFrom: formatIstDayShort(daily[dryPairIdx].date),
        dayTo: formatIstDayShort(daily[dryPairIdx + 1].date),
      },
      cropNote: cottonRainNote,
      icon: "harvest",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-harvest",
      category: "harvest",
      verdict: "WATCH",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.harvestWatch",
      reasonKey: "weatherPage.adviceEngine.reasons.harvestWatch",
      params: {
        day: todayLabel,
        rainProb: rainNext48Prob,
      },
      cropNote: cottonRainNote,
      icon: "harvest",
      rulesVersion,
    });
  }

  // 7. FROST / COLD (Tmin <= 4°C WATCH, <= 2°C warning-level)
  const coldDayIdx = days3.indexOf(coldestDayObj);
  const coldDayWind = getWindSpeedForDay(
    coldestDayObj,
    coldDayIdx >= 0 ? coldDayIdx : 0,
    forecast.current.windKmph
  );
  const isClearCalmCold =
    coldDayWind <= frCfg.calmWindKmh &&
    (coldestDayObj.conditionKey === "clear" ||
      coldestDayObj.conditionKey === "partly_cloudy");
  const isCropFrostSensitive =
    Boolean(cropNoteEntry?.frostSensitiveStages?.length) &&
    (!activeStage ||
      Boolean(cropNoteEntry?.frostSensitiveStages?.includes(activeStage)));

  if (minTemp72 <= frCfg.warningTempC) {
    cards.push({
      id: "advice-frost",
      category: "frost",
      verdict: "WATCH",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.frostWarning",
      reasonKey: isClearCalmCold
        ? "weatherPage.adviceEngine.reasons.frostCalmClear"
        : "weatherPage.adviceEngine.reasons.frostWarning",
      params: {
        day: coldestDayLabel,
        minTemp: minTemp72,
        wind: coldDayWind,
      },
      cropNote: isCropFrostSensitive
        ? {
            en: "Your selected crop/stage is sensitive to frost; light evening irrigation or covering small nursery beds can reduce cold injury (confirm with KVK).",
            hi: "चुनी गई फसल/अवस्था पाले के प्रति संवेदनशील है; शाम को हल्की सिंचाई या नर्सरी ढकने से पाले से बचाव हो सकता है (KVK से पुष्टि करें)।",
          }
        : undefined,
      icon: "frost",
      rulesVersion,
    });
  } else if (minTemp72 <= frCfg.watchTempC) {
    cards.push({
      id: "advice-frost",
      category: "frost",
      verdict: "WATCH",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.frostWatch",
      reasonKey: isClearCalmCold
        ? "weatherPage.adviceEngine.reasons.frostCalmClear"
        : "weatherPage.adviceEngine.reasons.frostWatch",
      params: {
        day: coldestDayLabel,
        minTemp: minTemp72,
        wind: coldDayWind,
      },
      cropNote: isCropFrostSensitive
        ? {
            en: "Keep nursery beds covered or give light evening irrigation where frost settles (confirm with KVK).",
            hi: "पाला पड़ने वाले क्षेत्रों में नर्सरी ढकें या शाम को हल्की सिंचाई पर विचार करें (KVK से पुष्टि करें)।",
          }
        : undefined,
      icon: "frost",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-frost",
      category: "frost",
      verdict: "GOOD_WINDOW",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.frostSafe",
      reasonKey: "weatherPage.adviceEngine.reasons.frostSafe",
      params: {
        day: coldestDayLabel,
        minTemp: minTemp72,
      },
      icon: "frost",
      rulesVersion,
    });
  }

  // 8. HEAT STRESS (Tmax >= 38°C WATCH, >= 42°C warning-level)
  const htCfg = WEATHER_ADVICE_THRESHOLDS.heat;
  const isCropHeatSensitive =
    Boolean(cropNoteEntry?.heatSensitiveStages?.length) &&
    (!activeStage ||
      Boolean(cropNoteEntry?.heatSensitiveStages?.includes(activeStage)));

  if (maxTemp72 >= htCfg.warningTempC) {
    cards.push({
      id: "advice-heat",
      category: "heat",
      verdict: "AVOID",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.heatWarning",
      reasonKey: "weatherPage.adviceEngine.reasons.heatWarning",
      params: {
        day: hottestDayLabel,
        maxTemp: roundNum(maxTemp72, 0),
      },
      cropNote: isCropHeatSensitive
        ? {
            en: "Heat during flowering/grain-fill can raise floret sterility; prefer light morning or evening irrigation.",
            hi: "फूल या दाने भरने की अवस्था में तेज गर्मी से उत्पादन घट सकता है; सुबह या शाम हल्की सिंचाई करें।",
          }
        : undefined,
      icon: "heat",
      rulesVersion,
    });
  } else if (maxTemp72 >= htCfg.watchTempC) {
    cards.push({
      id: "advice-heat",
      category: "heat",
      verdict: "WATCH",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.heatWatch",
      reasonKey: "weatherPage.adviceEngine.reasons.heatWatch",
      params: {
        day: hottestDayLabel,
        maxTemp: roundNum(maxTemp72, 0),
      },
      cropNote: isCropHeatSensitive
        ? {
            en: "Selected crop/stage benefits from early morning or evening irrigation during heat spells.",
            hi: "अधिक तापमान के दिनों में चुनी फसल को सुबह या शाम सिंचाई से राहत मिलती है।",
          }
        : undefined,
      icon: "heat",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-heat",
      category: "heat",
      verdict: "GOOD_WINDOW",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.heatSafe",
      reasonKey: "weatherPage.adviceEngine.reasons.heatSafe",
      params: {
        day: hottestDayLabel,
        maxTemp: roundNum(maxTemp72, 0),
      },
      icon: "heat",
      rulesVersion,
    });
  }

  // 9. WIND / STORM (gusts >= 40 km/h or WMO thunder codes 95-99)
  const wnCfg = WEATHER_ADVICE_THRESHOLDS.wind;
  const thunderSet = new Set<number>(wnCfg.thunderCodes);
  const thunderDay = days3.find(
    (d) =>
      (typeof d.weatherCode === "number" && thunderSet.has(d.weatherCode)) ||
      d.conditionKey === "thunderstorm"
  );
  const hasHourlyThunder = hourly.some(
    (h) => h.weatherCode !== null && thunderSet.has(h.weatherCode)
  );
  const windyDay =
    thunderDay ??
    days3.reduce((best, cur, idx) => {
      const gCur = getGustSpeedForDay(
        cur,
        idx,
        forecast.current.gustKmph ?? null,
        forecast.current.windKmph
      );
      const bestIdx = days3.indexOf(best);
      const gBest = getGustSpeedForDay(
        best,
        bestIdx >= 0 ? bestIdx : 0,
        forecast.current.gustKmph ?? null,
        forecast.current.windKmph
      );
      return gCur > gBest ? cur : best;
    }, todayDay);
  const windyDayLabel = formatIstDayShort(windyDay.date);

  if (gustNext72 >= wnCfg.stormGustsKmh || thunderDay || hasHourlyThunder) {
    cards.push({
      id: "advice-wind",
      category: "wind",
      verdict: "AVOID",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.windStorm",
      reasonKey:
        thunderDay || hasHourlyThunder
          ? "weatherPage.adviceEngine.reasons.windThunder"
          : "weatherPage.adviceEngine.reasons.windStorm",
      params: {
        day: windyDayLabel,
        gusts: roundNum(gustNext72, 0),
      },
      icon: "wind",
      rulesVersion,
    });
  } else if (gustNext72 >= wnCfg.watchGustsKmh) {
    cards.push({
      id: "advice-wind",
      category: "wind",
      verdict: "WATCH",
      priority: 2,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.windWatch",
      reasonKey: "weatherPage.adviceEngine.reasons.windWatch",
      params: {
        day: windyDayLabel,
        gusts: roundNum(gustNext72, 0),
      },
      icon: "wind",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-wind",
      category: "wind",
      verdict: "GOOD_WINDOW",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.windCalm",
      reasonKey: "weatherPage.adviceEngine.reasons.windCalm",
      params: {
        day: todayLabel,
        gusts: roundNum(gustNext72, 0),
      },
      icon: "wind",
      rulesVersion,
    });
  }

  // 10. DISEASE PRESSURE (humidity >= 85% for 8+ hours at 10-30°C OR fog 45, 48)
  const dsCfg = WEATHER_ADVICE_THRESHOLDS.disease;
  const fogSet = new Set<number>(dsCfg.fogCodes);
  const fogDay = days3.find(
    (d) =>
      (typeof d.weatherCode === "number" && fogSet.has(d.weatherCode)) ||
      d.conditionKey === "fog"
  );
  const hasCurrentFog =
    (typeof forecast.current.weatherCode === "number" &&
      fogSet.has(forecast.current.weatherCode)) ||
    forecast.current.conditionKey === "fog";
  const hasHourlyFog = hourly.some(
    (h) => h.weatherCode !== null && fogSet.has(h.weatherCode)
  );
  const { hasHumidityData, maxStreak, maxHumidity } =
    computeDiseaseWetHoursStreak(hourly);
  const currentHum = forecast.current.humidity ?? maxHumidity;
  const hasAnyFog = Boolean(fogDay || hasCurrentFog || hasHourlyFog);

  const cropDiseaseNote = cropNoteEntry?.humidDiseaseNoteEn
    ? {
        en: cropNoteEntry.humidDiseaseNoteEn,
        hi: cropNoteEntry.humidDiseaseNoteHi ?? "",
      }
    : undefined;

  if (maxStreak >= dsCfg.minConsecutiveHours || hasAnyFog) {
    cards.push({
      id: "advice-disease",
      category: "disease",
      verdict: "WATCH",
      priority: 1,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.diseaseHigh",
      reasonKey: hasAnyFog && maxStreak < dsCfg.minConsecutiveHours
        ? "weatherPage.adviceEngine.reasons.diseaseFog"
        : "weatherPage.adviceEngine.reasons.diseaseHigh",
      params: {
        day: fogDay ? formatIstDayShort(fogDay.date) : todayLabel,
        hours: maxStreak,
        humidity: maxHumidity > 0 ? maxHumidity : roundNum(currentHum ?? 85, 0),
      },
      cropNote: cropDiseaseNote,
      actionHref: "/disease",
      icon: "disease",
      rulesVersion,
    });
  } else if (hasHumidityData) {
    cards.push({
      id: "advice-disease",
      category: "disease",
      verdict: "GOOD_WINDOW",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.diseaseLow",
      reasonKey: "weatherPage.adviceEngine.reasons.diseaseLow",
      params: {
        day: todayLabel,
        humidity: maxHumidity,
        hours: maxStreak,
      },
      actionHref: "/disease",
      icon: "disease",
      rulesVersion,
    });
  }
  // If hourly humidity data is completely missing and no fog code exists, hide disease streak card cleanly.

  // 11. STORAGE & TRANSPORT
  const stCfg = WEATHER_ADVICE_THRESHOLDS.storage;
  const rainyTransitDay = days3.find(
    (d) =>
      (d.rainMm ?? 0) >= stCfg.rainRiskMm ||
      (d.rainProbability ?? 0) >= stCfg.rainRiskProbPct
  );
  const clearTransitDay = days3.find(
    (d) =>
      (d.rainMm ?? 0) < 0.5 &&
      (d.rainProbability ?? 0) <= 20
  );

  if (rainyTransitDay) {
    cards.push({
      id: "advice-storage",
      category: "storage",
      verdict: "WATCH",
      priority: 2,
      isWarning: true,
      titleKey: "weatherPage.adviceEngine.titles.storageCoverRain",
      reasonKey: clearTransitDay
        ? "weatherPage.adviceEngine.reasons.storageCoverWithClear"
        : "weatherPage.adviceEngine.reasons.storageCoverRain",
      params: {
        day: formatIstDayShort(rainyTransitDay.date),
        rainMm: roundNum(rainyTransitDay.rainMm ?? 0, 1),
        rainProb: roundNum(rainyTransitDay.rainProbability ?? 0, 0),
        clearDay: clearTransitDay
          ? formatIstDayShort(clearTransitDay.date)
          : tomorrowLabel,
      },
      icon: "storage",
      rulesVersion,
    });
  } else if (
    (maxHumidity >= stCfg.highHumidityPct ||
      (currentHum ?? 0) >= stCfg.highHumidityPct) &&
    (cropId === "onion" || cropId === "potato" || cropId === "tomato")
  ) {
    cards.push({
      id: "advice-storage",
      category: "storage",
      verdict: "WATCH",
      priority: 2,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.storageVentilate",
      reasonKey: "weatherPage.adviceEngine.reasons.storageVentilate",
      params: {
        day: todayLabel,
        humidity: roundNum(Math.max(maxHumidity, currentHum ?? 0), 0),
      },
      icon: "storage",
      rulesVersion,
    });
  } else {
    cards.push({
      id: "advice-storage",
      category: "storage",
      verdict: "GOOD_WINDOW",
      priority: 3,
      isWarning: false,
      titleKey: "weatherPage.adviceEngine.titles.storageGood",
      reasonKey: "weatherPage.adviceEngine.reasons.storageGood",
      params: {
        day: todayLabel,
        rainMm: rainNext72Mm,
        rainProb: rainNext48Prob,
      },
      icon: "storage",
      rulesVersion,
    });
  }

  // Sort strictly: warnings (priority 1) first -> DO_NOW -> GOOD_WINDOW -> remaining
  const getRankBucket = (card: FarmAdviceCard): number => {
    if (card.priority === 1) return 0;
    if (card.verdict === "DO_NOW") return 1;
    if (card.verdict === "GOOD_WINDOW") return 2;
    return 3;
  };

  return [...cards].sort((a, b) => {
    const ba = getRankBucket(a);
    const bb = getRankBucket(b);
    if (ba !== bb) return ba - bb;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return CATEGORY_TIE_ORDER[a.category] - CATEGORY_TIE_ORDER[b.category];
  });
}

export function resolveI18nTemplate(
  root: Record<string, unknown>,
  dottedKey: string,
  params?: Record<string, string | number>
): string {
  const parts = dottedKey.split(".");
  let cur: unknown = root;
  for (const part of parts) {
    if (typeof cur === "object" && cur !== null && part in cur) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      cur = null;
      break;
    }
  }
  let text = typeof cur === "string" ? cur : dottedKey;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
