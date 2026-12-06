import { getToday } from "@/lib/season";
import type {
  DataMode,
  WeatherDay,
  WeatherForecast,
  WeatherHourlyRain,
} from "@/lib/types";
import { getDataMode } from "./config";
import { createSeededRng } from "./seed";

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function getForecast(
  lat: number,
  lon: number,
  modeOverride?: DataMode
): Promise<WeatherForecast | null> {
  if (getDataMode(modeOverride) === "live") {
    return null;
  }

  const anchorDate = getToday({ search: "" });
  const demoFetchedAt = `${anchorDate}T09:00:00+05:30`;
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const rng = createSeededRng(`weather:${key}`);
  const days: WeatherDay[] = [];

  for (let i = 0; i < 7; i += 1) {
    const tempMinC = Math.round(11 + rng() * 6);
    const tempMaxC = Math.round(tempMinC + 10 + rng() * 8);
    const rainProbPct = Math.round(rng() * 65);
    const rainMm = rainProbPct > 45 ? Math.round((rainProbPct - 35) * 0.45) : 0;
    const humidityPct = Math.round(38 + rng() * 42);
    const windKmh = Math.round(6 + rng() * 20);

    let condition: WeatherDay["condition"] = "clear";
    let riskFlag: WeatherDay["riskFlag"] | undefined;

    if (rainMm >= 8 || rainProbPct >= 55) {
      condition = "rain";
      riskFlag = "rain";
    } else if (tempMaxC >= 38) {
      condition = "heat";
      riskFlag = "heat";
    } else if (windKmh >= 22) {
      condition = "wind";
      riskFlag = "wind";
    } else if (humidityPct > 65) {
      condition = "partly_cloudy";
    }

    days.push({
      date: addDays(anchorDate, i),
      tempMinC,
      tempMaxC,
      rainMm,
      rainProbPct,
      humidityPct,
      windKmh,
      condition,
      riskFlag,
    });
  }

  const todayProb = days[0]?.rainProbPct ?? 20;
  const hourlyRain: WeatherHourlyRain[] = Array.from({ length: 12 }, (_, idx) => {
    const hour = idx * 2;
    const hourLabel = `${String(hour).padStart(2, "0")}:00`;
    const wave = Math.round(todayProb * (0.65 + rng() * 0.55));
    const prob = Math.max(0, Math.min(100, wave));
    const mm = prob >= 50 ? Math.round((prob - 40) * 0.15 * 10) / 10 : 0;
    return { hourLabel, rainProbPct: prob, rainMm: mm };
  });

  return {
    lat,
    lon,
    days,
    hourlyRain,
    source: "Open-Meteo (Demo dataset)",
    fetchedAt: demoFetchedAt,
    demo: true,
  };
}
