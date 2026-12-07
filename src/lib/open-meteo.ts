import type { WeatherDay, WeatherForecast, WeatherHourlyRain } from "@/lib/types";

export type WmoConditionKey =
  | "clear"
  | "partly_cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "showers"
  | "thunderstorm"
  | "unknown";

export interface NormalizedWeatherCurrent {
  temperature: number | null;
  feelsLike: number | null;
  humidity: number | null;
  windKmph: number | null;
  gustKmph?: number | null;
  rainMm: number | null;
  weatherCode: number | null;
  conditionKey: WmoConditionKey;
  isDay: boolean | null;
  observedAt?: string | null;
}

export interface NormalizedWeatherToday {
  max: number | null;
  min: number | null;
  rainProbability: number | null;
  windMaxKmh?: number | null;
  windGustsMaxKmh?: number | null;
  et0Mm?: number | null;
  sunrise: string | null;
  sunset: string | null;
}

export interface NormalizedWeatherDay {
  date: string;
  min: number | null;
  max: number | null;
  weatherCode: number | null;
  conditionKey: WmoConditionKey;
  rainProbability: number | null;
  rainMm: number | null;
  windMaxKmh?: number | null;
  windGustsMaxKmh?: number | null;
  et0Mm?: number | null;
  sunrise?: string | null;
  sunset?: string | null;
}

export interface NormalizedWeatherHourlyPoint {
  time: string;
  tempC: number | null;
  humidityPct: number | null;
  rainProbPct: number | null;
  rainMm: number | null;
  windKmh: number | null;
  gustKmh: number | null;
  weatherCode: number | null;
  soilMoisture0To1cm: number | null;
}

export interface NormalizedWeatherPayload {
  source: "Open-Meteo";
  fetchedAt: string;
  timezone: "Asia/Kolkata";
  current: NormalizedWeatherCurrent;
  today: NormalizedWeatherToday;
  daily: NormalizedWeatherDay[];
  hourly?: NormalizedWeatherHourlyPoint[];
  hourlyRain?: WeatherHourlyRain[];
}

export interface OpenMeteoForecastRaw {
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    is_day?: number;
    precipitation?: number;
    rain?: number;
    weather_code?: number;
    cloud_cover?: number;
    wind_speed_10m?: number;
    wind_gusts_10m?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    relative_humidity_2m?: number[];
    precipitation_probability?: number[];
    precipitation?: number[];
    weather_code?: number[];
    wind_speed_10m?: number[];
    wind_gusts_10m?: number[];
    soil_moisture_0_to_1cm?: (number | null)[];
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    sunrise?: string[];
    sunset?: string[];
    precipitation_sum?: number[];
    precipitation_probability_max?: number[];
    wind_speed_10m_max?: number[];
    wind_gusts_10m_max?: number[];
    et0_fao_evapotranspiration?: number[];
  };
}

export function mapWmoCodeToConditionKey(
  code: number | null | undefined
): WmoConditionKey {
  if (typeof code !== "number" || !Number.isFinite(code)) return "unknown";
  if (code === 0) return "clear";
  if (code >= 1 && code <= 3) return "partly_cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code >= 61 && code <= 67) return "rain";
  if (code >= 71 && code <= 77) return "snow";
  if ((code >= 80 && code <= 82) || code === 85 || code === 86) return "showers";
  if (code >= 95 && code <= 99) return "thunderstorm";
  return "unknown";
}

function roundOrNull(val: unknown, decimals = 0): number | null {
  if (typeof val !== "number" || !Number.isFinite(val)) return null;
  if (decimals <= 0) return Math.round(val);
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function buildOpenMeteoForecastUrl(lat: number, lng: number): string {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lng));
  url.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m"
  );
  url.searchParams.set(
    "hourly",
    "temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,weather_code,soil_moisture_0_to_1cm"
  );
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration,sunrise,sunset"
  );
  url.searchParams.set("timezone", "Asia/Kolkata");
  url.searchParams.set("forecast_days", "7");
  url.searchParams.set("wind_speed_unit", "kmh");
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("precipitation_unit", "mm");
  return url.toString();
}

export function normalizeOpenMeteoResponse(
  raw: OpenMeteoForecastRaw,
  fetchedAt = new Date().toISOString()
): NormalizedWeatherPayload | null {
  const times = raw.daily?.time ?? [];
  if (times.length === 0) return null;

  const currentCode = roundOrNull(raw.current?.weather_code);
  const currentRainVal =
    roundOrNull(raw.current?.rain, 1) ?? roundOrNull(raw.current?.precipitation, 1);

  const current: NormalizedWeatherCurrent = {
    temperature: roundOrNull(raw.current?.temperature_2m, 1),
    feelsLike: roundOrNull(raw.current?.apparent_temperature, 1),
    humidity: roundOrNull(raw.current?.relative_humidity_2m),
    windKmph: roundOrNull(raw.current?.wind_speed_10m, 1),
    gustKmph: roundOrNull(raw.current?.wind_gusts_10m, 1),
    rainMm: currentRainVal,
    weatherCode: currentCode,
    conditionKey: mapWmoCodeToConditionKey(currentCode),
    isDay:
      typeof raw.current?.is_day === "number" ? raw.current.is_day === 1 : null,
    observedAt: typeof raw.current?.time === "string" ? raw.current.time : null,
  };

  const daily: NormalizedWeatherDay[] = times.slice(0, 7).map((date, idx) => {
    const code = roundOrNull(raw.daily?.weather_code?.[idx]);
    return {
      date,
      min: roundOrNull(raw.daily?.temperature_2m_min?.[idx], 1),
      max: roundOrNull(raw.daily?.temperature_2m_max?.[idx], 1),
      weatherCode: code,
      conditionKey: mapWmoCodeToConditionKey(code),
      rainProbability: roundOrNull(raw.daily?.precipitation_probability_max?.[idx]),
      rainMm: roundOrNull(raw.daily?.precipitation_sum?.[idx], 1),
      windMaxKmh: roundOrNull(raw.daily?.wind_speed_10m_max?.[idx], 1),
      windGustsMaxKmh: roundOrNull(raw.daily?.wind_gusts_10m_max?.[idx], 1),
      et0Mm: roundOrNull(raw.daily?.et0_fao_evapotranspiration?.[idx], 2),
      sunrise: raw.daily?.sunrise?.[idx] ?? null,
      sunset: raw.daily?.sunset?.[idx] ?? null,
    };
  });

  const today: NormalizedWeatherToday = {
    max: daily[0]?.max ?? null,
    min: daily[0]?.min ?? null,
    rainProbability: daily[0]?.rainProbability ?? null,
    windMaxKmh: daily[0]?.windMaxKmh ?? null,
    windGustsMaxKmh: daily[0]?.windGustsMaxKmh ?? null,
    et0Mm: daily[0]?.et0Mm ?? null,
    sunrise: raw.daily?.sunrise?.[0] ?? null,
    sunset: raw.daily?.sunset?.[0] ?? null,
  };

  const hourlyTimes = raw.hourly?.time ?? [];
  const currentIsoHourPrefix =
    typeof raw.current?.time === "string" ? raw.current.time.slice(0, 13) : null;
  let startIdx = 0;
  if (currentIsoHourPrefix) {
    const foundIdx = hourlyTimes.findIndex((t) =>
      t.startsWith(currentIsoHourPrefix)
    );
    if (foundIdx >= 0) startIdx = foundIdx;
  }

  const hourly: NormalizedWeatherHourlyPoint[] = [];
  const maxEnd = Math.min(startIdx + 72, hourlyTimes.length);
  for (let i = startIdx; i < maxEnd; i += 1) {
    const t = hourlyTimes[i];
    if (!t) continue;
    hourly.push({
      time: t,
      tempC: roundOrNull(raw.hourly?.temperature_2m?.[i], 1),
      humidityPct: roundOrNull(raw.hourly?.relative_humidity_2m?.[i]),
      rainProbPct: roundOrNull(raw.hourly?.precipitation_probability?.[i]),
      rainMm: roundOrNull(raw.hourly?.precipitation?.[i], 1),
      windKmh: roundOrNull(raw.hourly?.wind_speed_10m?.[i], 1),
      gustKmh: roundOrNull(raw.hourly?.wind_gusts_10m?.[i], 1),
      weatherCode: roundOrNull(raw.hourly?.weather_code?.[i]),
      soilMoisture0To1cm: roundOrNull(raw.hourly?.soil_moisture_0_to_1cm?.[i], 3),
    });
  }

  const hourlyRain: WeatherHourlyRain[] = [];
  for (let i = 0; i < Math.min(24, hourlyTimes.length); i += 2) {
    const iso = hourlyTimes[i] ?? "";
    const prob = roundOrNull(raw.hourly?.precipitation_probability?.[i]);
    const mm = roundOrNull(raw.hourly?.precipitation?.[i], 1);
    if (prob === null && mm === null) continue;
    const hourLabel = iso.includes("T")
      ? iso.split("T")[1].slice(0, 5)
      : `${String(i).padStart(2, "0")}:00`;
    hourlyRain.push({
      hourLabel,
      rainProbPct: prob ?? 0,
      rainMm: mm ?? 0,
    });
  }

  return {
    source: "Open-Meteo",
    fetchedAt,
    timezone: "Asia/Kolkata",
    current,
    today,
    daily,
    hourly,
    hourlyRain,
  };
}

export function wmoToDayCondition(
  key: WmoConditionKey,
  maxTemp?: number | null,
  windKmph?: number | null
): WeatherDay["condition"] {
  if (
    key === "rain" ||
    key === "drizzle" ||
    key === "showers" ||
    key === "thunderstorm" ||
    key === "snow"
  ) {
    return "rain";
  }
  if (typeof maxTemp === "number" && maxTemp >= 38) return "heat";
  if (typeof windKmph === "number" && windKmph >= 22) return "wind";
  if (key === "fog" || key === "partly_cloudy" || key === "unknown") {
    return "partly_cloudy";
  }
  return "clear";
}

function averageDayHumidity(
  date: string,
  hourly: NormalizedWeatherHourlyPoint[] | undefined
): number | null {
  if (!hourly || hourly.length === 0) return null;
  const vals = hourly
    .filter((h) => h.time.startsWith(date) && typeof h.humidityPct === "number")
    .map((h) => h.humidityPct as number);
  if (vals.length === 0) return null;
  return Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length);
}

/**
 * Adapts real normalized Open-Meteo data into the WeatherForecast shape
 * consumed by the deterministic weather advice helpers.
 */
export function toWeatherForecastForAdvice(
  payload: NormalizedWeatherPayload,
  lat: number,
  lon: number
): WeatherForecast {
  const days: WeatherDay[] = payload.daily.map((d, idx) => {
    const hourlyHum = averageDayHumidity(d.date, payload.hourly);
    const humidity =
      hourlyHum ?? (idx === 0 ? payload.current.humidity ?? 0 : 0);
    const wind =
      d.windMaxKmh ?? (idx === 0 ? payload.current.windKmph ?? 0 : 0);
    const maxTemp = d.max ?? 0;
    const minTemp = d.min ?? 0;
    const rainProb = d.rainProbability ?? 0;
    const rainMm = d.rainMm ?? 0;
    const condition = wmoToDayCondition(d.conditionKey, d.max, wind);
    let riskFlag: WeatherDay["riskFlag"] | undefined;
    if (rainMm >= 8 || rainProb >= 55) {
      riskFlag = "rain";
    } else if (maxTemp >= 38) {
      riskFlag = "heat";
    } else if (wind >= 22) {
      riskFlag = "wind";
    }
    return {
      date: d.date,
      tempMinC: Math.round(minTemp),
      tempMaxC: Math.round(maxTemp),
      rainMm,
      rainProbPct: Math.round(rainProb),
      humidityPct: Math.round(humidity),
      windKmh: Math.round(wind),
      condition,
      riskFlag,
    };
  });

  return {
    lat,
    lon,
    days,
    hourlyRain: payload.hourlyRain,
    source: payload.source,
    fetchedAt: payload.fetchedAt,
    demo: false,
  };
}

/**
 * Fetches real 7-day Open-Meteo weather forecast via `/api/weather` when running in browser.
 * Returns null when offline or unreachable so callers can fall back cleanly.
 */
export async function fetchOpenMeteoForecast(
  lat: number,
  lon: number
): Promise<WeatherForecast | null> {
  if (
    typeof window === "undefined" ||
    !window.location?.origin?.startsWith("http")
  ) {
    return null;
  }
  try {
    const res = await fetch(
      `/api/weather?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lon)}`
    );
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    const candidate = raw as {
      ok?: unknown;
      status?: unknown;
      source?: unknown;
      fetchedAt?: unknown;
      data?: unknown;
      timezone?: unknown;
      current?: unknown;
      today?: unknown;
      daily?: unknown;
    };
    const payload =
      candidate.data && typeof candidate.data === "object"
        ? (candidate.data as NormalizedWeatherPayload)
        : (candidate as unknown as NormalizedWeatherPayload);
    if (
      candidate.ok !== true ||
      candidate.status === "NO_DATA" ||
      candidate.status === "NEEDS_LOCATION" ||
      payload.source !== "Open-Meteo" ||
      typeof payload.fetchedAt !== "string" ||
      typeof payload.current !== "object" ||
      payload.current === null ||
      typeof payload.today !== "object" ||
      payload.today === null ||
      !Array.isArray(payload.daily)
    ) {
      return null;
    }
    return toWeatherForecastForAdvice(payload, lat, lon);
  } catch {
    return null;
  }
}
