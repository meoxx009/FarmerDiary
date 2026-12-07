import type { NormalizedWeatherDay, NormalizedWeatherHourlyPoint, NormalizedWeatherPayload } from "@/lib/open-meteo";
import { getToday } from "@/lib/season";

export type DevScenarioId =
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f"
  | "g"
  | "no_data"
  | "needs_location";

export interface DevScenarioResult {
  status: "OK" | "NO_DATA" | "NEEDS_LOCATION";
  weather: NormalizedWeatherPayload | null;
  cropOverride?: string;
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T12:00:00+05:30`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function build72Hourly(
  anchorDate: string,
  perHour: (hourIdx: number, dateIso: string, hourOfDay: number) => Partial<NormalizedWeatherHourlyPoint>
): NormalizedWeatherHourlyPoint[] {
  const points: NormalizedWeatherHourlyPoint[] = [];
  for (let h = 0; h < 72; h += 1) {
    const dayOffset = Math.floor(h / 24);
    const hourOfDay = h % 24;
    const dateIso = addDaysIso(anchorDate, dayOffset);
    const time = `${dateIso}T${String(hourOfDay).padStart(2, "0")}:00`;
    points.push({
      time,
      tempC: 20,
      humidityPct: 55,
      rainProbPct: 10,
      rainMm: 0,
      windKmh: 7,
      gustKmh: 12,
      weatherCode: 0,
      soilMoisture0To1cm: 0.22,
      ...perHour(h, dateIso, hourOfDay),
    });
  }
  return points;
}

function buildBaseDays(
  anchorDate: string,
  overrideFn?: (idx: number) => Partial<NormalizedWeatherDay>
): NormalizedWeatherDay[] {
  return Array.from({ length: 7 }, (_, idx) => {
    const date = addDaysIso(anchorDate, idx);
    const base: NormalizedWeatherDay = {
      date,
      min: 11,
      max: 25,
      weatherCode: 0,
      conditionKey: "clear",
      rainProbability: 10,
      rainMm: 0,
      windMaxKmh: 9,
      windGustsMaxKmh: 14,
      et0Mm: 3.2,
      sunrise: `${date}T06:45`,
      sunset: `${date}T17:38`,
    };
    return { ...base, ...(overrideFn ? overrideFn(idx) : {}) };
  });
}

/**
 * Dev-only weather scenario fixtures for local verification & visual screenshots.
 * Strictly gated by NODE_ENV !== "production".
 */
export function getDevWeatherScenario(rawScenario: string | null): DevScenarioResult | null {
  if (process.env.NODE_ENV === "production") return null;
  if (!rawScenario) return null;
  const scenario = rawScenario.trim().toLowerCase() as DevScenarioId;

  if (scenario === "no_data") {
    return { status: "NO_DATA", weather: null };
  }
  if (scenario === "needs_location") {
    return { status: "NEEDS_LOCATION", weather: null };
  }

  const anchorDate = getToday({ search: "" });
  const fetchedAt = `${anchorDate}T09:30:00+05:30`;

  if (scenario === "a") {
    const daily = buildBaseDays(anchorDate, () => ({
      min: 10,
      max: 24,
      weatherCode: 0,
      conditionKey: "clear",
      rainProbability: 5,
      rainMm: 0,
      windMaxKmh: 8,
      windGustsMaxKmh: 12,
      et0Mm: 3.4,
    }));
    const hourly = build72Hourly(anchorDate, (_, __, hr) => ({
      tempC: hr >= 11 && hr <= 16 ? 24 : 13,
      humidityPct: hr >= 6 && hr <= 8 ? 62 : 45,
      rainProbPct: 5,
      rainMm: 0,
      windKmh: hr >= 6 && hr <= 9 ? 6 : 9,
      gustKmh: 12,
      weatherCode: 0,
      soilMoisture0To1cm: 0.21,
    }));
    return {
      status: "OK",
      cropOverride: "wheat",
      weather: {
        source: "Open-Meteo",
        fetchedAt,
        timezone: "Asia/Kolkata",
        current: {
          temperature: 22,
          feelsLike: 22,
          humidity: 48,
          windKmph: 7,
          gustKmph: 11,
          rainMm: 0,
          weatherCode: 0,
          conditionKey: "clear",
          isDay: true,
        },
        today: {
          max: daily[0].max,
          min: daily[0].min,
          rainProbability: daily[0].rainProbability,
          windMaxKmh: daily[0].windMaxKmh,
          windGustsMaxKmh: daily[0].windGustsMaxKmh,
          et0Mm: daily[0].et0Mm,
          sunrise: daily[0].sunrise ?? null,
          sunset: daily[0].sunset ?? null,
        },
        daily,
        hourly,
        hourlyRain: hourly.slice(0, 24).filter((_, i) => i % 2 === 0).map((h) => ({
          hourLabel: h.time.slice(11, 16),
          rainProbPct: h.rainProbPct ?? 0,
          rainMm: h.rainMm ?? 0,
        })),
      },
    };
  }

  if (scenario === "b") {
    const daily = buildBaseDays(anchorDate, (idx) =>
      idx === 1
        ? {
            min: 16,
            max: 23,
            weatherCode: 63,
            conditionKey: "rain",
            rainProbability: 85,
            rainMm: 15,
            windMaxKmh: 22,
            windGustsMaxKmh: 34,
            et0Mm: 1.4,
          }
        : idx === 0
          ? {
              min: 17,
              max: 26,
              weatherCode: 3,
              conditionKey: "partly_cloudy",
              rainProbability: 45,
              rainMm: 2,
              windMaxKmh: 16,
              windGustsMaxKmh: 26,
              et0Mm: 2.6,
            }
          : {}
    );
    const hourly = build72Hourly(anchorDate, (h) => ({
      tempC: h >= 24 && h < 48 ? 19 : 23,
      humidityPct: h >= 24 && h < 48 ? 82 : 65,
      rainProbPct: h >= 24 && h < 48 ? 85 : 35,
      rainMm: h >= 26 && h < 34 ? 2 : 0,
      windKmh: h >= 24 && h < 48 ? 20 : 14,
      gustKmh: h >= 24 && h < 48 ? 32 : 24,
      weatherCode: h >= 24 && h < 48 ? 63 : 3,
      soilMoisture0To1cm: h >= 30 ? 0.38 : 0.25,
    }));
    return {
      status: "OK",
      weather: {
        source: "Open-Meteo",
        fetchedAt,
        timezone: "Asia/Kolkata",
        current: {
          temperature: 24,
          feelsLike: 24,
          humidity: 68,
          windKmph: 15,
          gustKmph: 25,
          rainMm: 0.5,
          weatherCode: 3,
          conditionKey: "partly_cloudy",
          isDay: true,
        },
        today: {
          max: daily[0].max,
          min: daily[0].min,
          rainProbability: daily[0].rainProbability,
          windMaxKmh: daily[0].windMaxKmh,
          windGustsMaxKmh: daily[0].windGustsMaxKmh,
          et0Mm: daily[0].et0Mm,
          sunrise: daily[0].sunrise ?? null,
          sunset: daily[0].sunset ?? null,
        },
        daily,
        hourly,
        hourlyRain: hourly.slice(0, 24).filter((_, i) => i % 2 === 0).map((h) => ({
          hourLabel: h.time.slice(11, 16),
          rainProbPct: h.rainProbPct ?? 0,
          rainMm: h.rainMm ?? 0,
        })),
      },
    };
  }

  if (scenario === "c") {
    const daily = buildBaseDays(anchorDate, (idx) =>
      idx === 0
        ? {
            min: 19,
            max: 30,
            weatherCode: 95,
            conditionKey: "thunderstorm",
            rainProbability: 75,
            rainMm: 9,
            windMaxKmh: 28,
            windGustsMaxKmh: 45,
            et0Mm: 3.1,
          }
        : {}
    );
    const hourly = build72Hourly(anchorDate, (h) => ({
      tempC: 25,
      humidityPct: h < 24 ? 76 : 55,
      rainProbPct: h < 18 ? 70 : 15,
      rainMm: h >= 12 && h <= 16 ? 2 : 0,
      windKmh: h < 18 ? 26 : 9,
      gustKmh: h < 18 ? 45 : 14,
      weatherCode: h >= 12 && h <= 16 ? 95 : 1,
      soilMoisture0To1cm: 0.24,
    }));
    return {
      status: "OK",
      weather: {
        source: "Open-Meteo",
        fetchedAt,
        timezone: "Asia/Kolkata",
        current: {
          temperature: 27,
          feelsLike: 27,
          humidity: 72,
          windKmph: 28,
          gustKmph: 45,
          rainMm: 2,
          weatherCode: 95,
          conditionKey: "thunderstorm",
          isDay: true,
        },
        today: {
          max: daily[0].max,
          min: daily[0].min,
          rainProbability: daily[0].rainProbability,
          windMaxKmh: daily[0].windMaxKmh,
          windGustsMaxKmh: daily[0].windGustsMaxKmh,
          et0Mm: daily[0].et0Mm,
          sunrise: daily[0].sunrise ?? null,
          sunset: daily[0].sunset ?? null,
        },
        daily,
        hourly,
        hourlyRain: hourly.slice(0, 24).filter((_, i) => i % 2 === 0).map((h) => ({
          hourLabel: h.time.slice(11, 16),
          rainProbPct: h.rainProbPct ?? 0,
          rainMm: h.rainMm ?? 0,
        })),
      },
    };
  }

  if (scenario === "d") {
    const daily = buildBaseDays(anchorDate, (idx) =>
      idx === 0 || idx === 1
        ? {
            min: 2,
            max: 19,
            weatherCode: 0,
            conditionKey: "clear",
            rainProbability: 0,
            rainMm: 0,
            windMaxKmh: 5,
            windGustsMaxKmh: 8,
            et0Mm: 2.1,
          }
        : {}
    );
    const hourly = build72Hourly(anchorDate, (_, __, hr) => ({
      tempC: hr <= 6 ? 2 : 19,
      humidityPct: 50,
      rainProbPct: 0,
      rainMm: 0,
      windKmh: 5,
      gustKmh: 8,
      weatherCode: 0,
      soilMoisture0To1cm: 0.22,
    }));
    return {
      status: "OK",
      weather: {
        source: "Open-Meteo",
        fetchedAt,
        timezone: "Asia/Kolkata",
        current: {
          temperature: 6,
          feelsLike: 4,
          humidity: 55,
          windKmph: 5,
          gustKmph: 8,
          rainMm: 0,
          weatherCode: 0,
          conditionKey: "clear",
          isDay: false,
        },
        today: {
          max: daily[0].max,
          min: daily[0].min,
          rainProbability: daily[0].rainProbability,
          windMaxKmh: daily[0].windMaxKmh,
          windGustsMaxKmh: daily[0].windGustsMaxKmh,
          et0Mm: daily[0].et0Mm,
          sunrise: daily[0].sunrise ?? null,
          sunset: daily[0].sunset ?? null,
        },
        daily,
        hourly,
        hourlyRain: hourly.slice(0, 24).filter((_, i) => i % 2 === 0).map((h) => ({
          hourLabel: h.time.slice(11, 16),
          rainProbPct: 0,
          rainMm: 0,
        })),
      },
    };
  }

  return null;
}
