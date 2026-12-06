import weatherRulesJson from "@/data/weatherRules.json";
import type { SeasonType, WeatherDay, WeatherForecast } from "@/lib/types";

// 🔍 TODO: Verify crop- and season-specific thresholds and advisories against
// ICAR / KVK Agromet documents before marking rules as verified.

export type WeatherTrigger =
  | "high_wind_or_rain"
  | "heavy_rain"
  | "hot_and_dry"
  | "high_humidity"
  | "calm_clear";

export interface WeatherRuleDef {
  id: string;
  crop: string;
  season: SeasonType | "*";
  trigger: WeatherTrigger;
  titleEn: string;
  titleHi: string;
  adviceEn: string;
  adviceHi: string;
  source: string;
  verified: boolean;
}

export interface WeatherAdviceItem {
  id: string;
  trigger: WeatherTrigger;
  crop: string;
  season: SeasonType | "*";
  titleEn: string;
  titleHi: string;
  adviceEn: string;
  adviceHi: string;
  source: string;
  verified: boolean;
}

const RULES: ReadonlyArray<WeatherRuleDef> =
  weatherRulesJson as ReadonlyArray<WeatherRuleDef>;

function detectActiveTriggers(days: ReadonlyArray<WeatherDay>): Set<WeatherTrigger> {
  const active = new Set<WeatherTrigger>();
  const today = days[0];
  if (!today) return active;

  // Check wind or rain on today or next 2 days for spray safety
  const nearDays = days.slice(0, 2);
  if (
    nearDays.some(
      (d) => d.windKmh >= 18 || d.rainProbPct >= 50 || d.rainMm >= 2
    )
  ) {
    active.add("high_wind_or_rain");
  }

  // Heavy rain across 7-day forecast window
  if (days.some((d) => d.rainMm >= 10 || d.rainProbPct >= 70)) {
    active.add("heavy_rain");
  }

  // Hot and dry on today / tomorrow
  if (
    nearDays.some((d) => d.tempMaxC >= 35 && d.humidityPct <= 45)
  ) {
    active.add("hot_and_dry");
  }

  // Sustained high humidity
  if (nearDays.some((d) => d.humidityPct >= 72)) {
    active.add("high_humidity");
  }

  if (active.size === 0) {
    active.add("calm_clear");
  }

  return active;
}

/**
 * Derives crop- and season-aware weather advice cards strictly from versioned JSON rules.
 * Every returned rule carries an explicit source ("General guidance" until ICAR/KVK verified).
 */
export function deriveWeatherAdvice(params: {
  crop: string;
  season: SeasonType;
  forecast: WeatherForecast | null;
}): ReadonlyArray<WeatherAdviceItem> {
  const { crop, season, forecast } = params;
  if (!forecast || forecast.days.length === 0) {
    return [];
  }

  const triggers = detectActiveTriggers(forecast.days);
  const cropNormalized = crop.toLowerCase();

  const matched = RULES.filter((rule) => {
    const triggerMatch = triggers.has(rule.trigger);
    const cropMatch = rule.crop === "*" || rule.crop.toLowerCase() === cropNormalized;
    const seasonMatch = rule.season === "*" || rule.season === season;
    return triggerMatch && cropMatch && seasonMatch;
  });

  // Order crop-specific rules first, then universal rules
  const sorted = [...matched].sort((a, b) => {
    const aSpecific = a.crop !== "*" ? 0 : 1;
    const bSpecific = b.crop !== "*" ? 0 : 1;
    return aSpecific - bSpecific;
  });

  return sorted.map((r) => ({
    id: r.id,
    trigger: r.trigger,
    crop: r.crop,
    season: r.season,
    titleEn: r.titleEn,
    titleHi: r.titleHi,
    adviceEn: r.adviceEn,
    adviceHi: r.adviceHi,
    source: r.verified ? r.source : "General guidance",
    verified: r.verified,
  }));
}
