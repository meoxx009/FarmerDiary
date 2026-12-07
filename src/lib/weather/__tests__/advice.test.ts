import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import enDict from "@/i18n/en.json";
import hiDict from "@/i18n/hi.json";
import { GET as weatherRouteGET } from "@/app/api/weather/route";
import {
  buildOpenMeteoForecastUrl,
  normalizeOpenMeteoResponse,
  type NormalizedWeatherDay,
  type NormalizedWeatherHourlyPoint,
  type NormalizedWeatherPayload,
} from "@/lib/open-meteo";
import {
  buildWeatherAdvice,
  resolveI18nTemplate,
  type FarmAdviceCard,
} from "@/lib/weather/advice";

function addDays(baseIso: string, delta: number): string {
  const dt = new Date(`${baseIso}T12:00:00+05:30`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function makeHourly(
  anchorDate: string,
  fn?: (
    hIdx: number,
    dateIso: string,
    hour: number
  ) => Partial<NormalizedWeatherHourlyPoint>
): NormalizedWeatherHourlyPoint[] {
  const out: NormalizedWeatherHourlyPoint[] = [];
  for (let i = 0; i < 72; i += 1) {
    const dateIso = addDays(anchorDate, Math.floor(i / 24));
    const hr = i % 24;
    out.push({
      time: `${dateIso}T${String(hr).padStart(2, "0")}:00`,
      tempC: 20,
      humidityPct: 50,
      rainProbPct: 5,
      rainMm: 0,
      windKmh: 7,
      gustKmh: 11,
      weatherCode: 0,
      soilMoisture0To1cm: 0.22,
      ...(fn ? fn(i, dateIso, hr) : {}),
    });
  }
  return out;
}

function makeDaily(
  anchorDate: string,
  fn?: (idx: number, dateIso: string) => Partial<NormalizedWeatherDay>
): NormalizedWeatherDay[] {
  return Array.from({ length: 7 }, (_, idx) => {
    const date = addDays(anchorDate, idx);
    return {
      date,
      min: 10,
      max: 24,
      weatherCode: 0,
      conditionKey: "clear",
      rainProbability: 5,
      rainMm: 0,
      windMaxKmh: 8,
      windGustsMaxKmh: 12,
      et0Mm: 3.3,
      sunrise: `${date}T06:45`,
      sunset: `${date}T17:38`,
      ...(fn ? fn(idx, date) : {}),
    };
  });
}

function makeForecastPayload(
  anchorDate: string,
  dailyFn?: (idx: number, dateIso: string) => Partial<NormalizedWeatherDay>,
  hourlyFn?: (
    hIdx: number,
    dateIso: string,
    hour: number
  ) => Partial<NormalizedWeatherHourlyPoint>,
  currentOverrides?: Partial<NormalizedWeatherPayload["current"]>
): NormalizedWeatherPayload {
  const daily = makeDaily(anchorDate, dailyFn);
  const hourly = makeHourly(anchorDate, hourlyFn);
  return {
    source: "Open-Meteo",
    fetchedAt: `${anchorDate}T09:00:00+05:30`,
    timezone: "Asia/Kolkata",
    current: {
      temperature: 20,
      feelsLike: 20,
      humidity: 50,
      windKmph: 8,
      gustKmph: 12,
      rainMm: 0,
      weatherCode: 0,
      conditionKey: "clear",
      isDay: true,
      ...currentOverrides,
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
  };
}

function findCard(
  cards: ReadonlyArray<FarmAdviceCard>,
  category: FarmAdviceCard["category"]
): FarmAdviceCard | undefined {
  return cards.find((c) => c.category === category);
}

function assertAllKeysAndSafety(cards: ReadonlyArray<FarmAdviceCard>) {
  const enRoot = enDict as unknown as Record<string, unknown>;
  const hiRoot = hiDict as unknown as Record<string, unknown>;
  for (const card of cards) {
    const titleEn = resolveI18nTemplate(enRoot, card.titleKey, card.params);
    const titleHi = resolveI18nTemplate(hiRoot, card.titleKey, card.params);
    const reasonEn = resolveI18nTemplate(enRoot, card.reasonKey, card.params);
    const reasonHi = resolveI18nTemplate(hiRoot, card.reasonKey, card.params);

    // Every titleKey & reasonKey must exist in BOTH en.json & hi.json
    expect(titleEn).not.toBe(card.titleKey);
    expect(titleHi).not.toBe(card.titleKey);
    expect(reasonEn).not.toBe(card.reasonKey);
    expect(reasonHi).not.toBe(card.reasonKey);

    // Never show "live", chemical doses, or product brand names
    const combined = `${titleEn} ${titleHi} ${reasonEn} ${reasonHi}`.toLowerCase();
    expect(combined).not.toMatch(/\blive\b/);
    expect(combined).not.toMatch(/\b\d+\s*(ml\/l|gram|ppm|kg\/acre)\b/);
    expect(combined).not.toMatch(/(roundup|bavistin|confidor|urea\s*\d+\s*kg)/);

    if (card.bestWindow) {
      expect(card.bestWindow.from).toContain("IST");
      expect(card.bestWindow.to).toContain("IST");
    }
  }
}

describe("weather advice engine (Phase 2 & 5 scenarios a-i)", () => {
  const ANCHOR = "2026-12-08";

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("checks Open-Meteo URL contains all verified daily & hourly fields in Asia/Kolkata", () => {
    const url = buildOpenMeteoForecastUrl(23.2599, 77.4126);
    expect(url).toContain("timezone=Asia%2FKolkata");
    expect(url).toContain("wind_speed_10m_max");
    expect(url).toContain("wind_gusts_10m_max");
    expect(url).toContain("et0_fao_evapotranspiration");
    expect(url).toContain("relative_humidity_2m");
    expect(url).toContain("soil_moisture_0_to_1cm");
  });

  it("(a) clear, dry, cold wheat day in Bhopal (Dec): >=8 cards, spray GOOD_WINDOW + 3h IST window", () => {
    const payload = makeForecastPayload(
      ANCHOR,
      () => ({ min: 10, max: 24, rainMm: 0, rainProbability: 5, windMaxKmh: 7, windGustsMaxKmh: 11 }),
      (_, __, hr) => ({ tempC: hr >= 6 && hr <= 9 ? 15 : 22, windKmh: 6, gustKmh: 10, rainProbPct: 5, rainMm: 0 })
    );
    const cards = buildWeatherAdvice({ forecast: payload, crop: "wheat", season: "rabi" });
    expect(cards.length).toBeGreaterThanOrEqual(8);
    assertAllKeysAndSafety(cards);

    const spray = findCard(cards, "spray");
    expect(spray?.verdict).toBe("GOOD_WINDOW");
    expect(spray?.bestWindow?.from).toContain("IST");
    expect(spray?.bestWindow?.to).toContain("IST");

    const harvest = findCard(cards, "harvest");
    expect(harvest?.verdict).toBe("GOOD_WINDOW");
  });

  it("(b) 15 mm rain tomorrow: spray AVOID, fertilizer AVOID, irrigation WAIT, harvest AVOID", () => {
    const payload = makeForecastPayload(
      ANCHOR,
      (idx) =>
        idx === 1
          ? { min: 16, max: 23, rainMm: 15, rainProbability: 85, windMaxKmh: 22, windGustsMaxKmh: 34 }
          : { min: 17, max: 26, rainMm: 2, rainProbability: 45, windMaxKmh: 16, windGustsMaxKmh: 26 },
      (hIdx) => ({
        rainProbPct: hIdx >= 24 && hIdx < 48 ? 85 : 40,
        rainMm: hIdx >= 26 && hIdx < 34 ? 2 : 0,
        windKmh: 18,
        gustKmh: 30,
      })
    );
    const cards = buildWeatherAdvice({ forecast: payload, crop: "wheat", season: "rabi" });
    expect(cards.length).toBeGreaterThanOrEqual(8);
    assertAllKeysAndSafety(cards);

    expect(findCard(cards, "spray")?.verdict).toBe("AVOID");
    expect(findCard(cards, "fertilizer")?.verdict).toBe("AVOID");
    expect(findCard(cards, "irrigation")?.verdict).toBe("WAIT");
    expect(findCard(cards, "harvest")?.verdict).toBe("AVOID");
    // Warnings priority 1 sorted ahead of priority 3 cards
    expect(cards[0].priority).toBe(1);
  });

  it("(c) gusts 45 km/h + thunder code 95: wind storm AVOID alert at top & spray AVOID", () => {
    const payload = makeForecastPayload(
      ANCHOR,
      (idx) =>
        idx === 0
          ? { min: 19, max: 30, weatherCode: 95, conditionKey: "thunderstorm", rainMm: 8, rainProbability: 75, windMaxKmh: 28, windGustsMaxKmh: 45 }
          : {},
      (hIdx) => ({
        weatherCode: hIdx < 12 ? 95 : 1,
        windKmh: hIdx < 12 ? 28 : 8,
        gustKmh: hIdx < 12 ? 45 : 12,
        rainProbPct: hIdx < 12 ? 75 : 10,
      })
    );
    const cards = buildWeatherAdvice({ forecast: payload, season: "kharif" });
    expect(cards.length).toBeGreaterThanOrEqual(8);
    assertAllKeysAndSafety(cards);

    const wind = findCard(cards, "wind");
    expect(wind?.verdict).toBe("AVOID");
    expect(wind?.isWarning).toBe(true);
    expect(wind?.priority).toBe(1);
    expect(findCard(cards, "spray")?.verdict).toBe("AVOID");
  });

  it("(d) Tmin 2 C clear calm night: frost alert priority 1 + crop-sensitive tip for flowering wheat", () => {
    const payload = makeForecastPayload(
      ANCHOR,
      (idx) => (idx <= 1 ? { min: 2, max: 18, windMaxKmh: 5, windGustsMaxKmh: 8, conditionKey: "clear" } : {}),
      (_, __, hr) => ({ tempC: hr <= 6 ? 2 : 18, windKmh: 5, gustKmh: 8 })
    );
    const cards = buildWeatherAdvice({
      forecast: payload,
      crop: "wheat",
      stage: "flowering",
      season: "rabi",
    });
    expect(cards.length).toBeGreaterThanOrEqual(8);
    assertAllKeysAndSafety(cards);

    const frost = findCard(cards, "frost");
    expect(frost?.verdict).toBe("WATCH");
    expect(frost?.priority).toBe(1);
    expect(frost?.isWarning).toBe(true);
    expect(frost?.cropNote?.en).toContain("sensitive to frost");
  });

  it("(e) Tmax 41 C: heat stress WATCH priority 1 + fertilizer avoid heat", () => {
    const payload = makeForecastPayload(
      ANCHOR,
      (idx) => (idx <= 1 ? { min: 25, max: 41, et0Mm: 6.2 } : {}),
      (_, __, hr) => ({ tempC: hr >= 11 && hr <= 16 ? 41 : 27 })
    );
    const cards = buildWeatherAdvice({ forecast: payload, crop: "tomato", stage: "flowering", season: "zaid" });
    expect(cards.length).toBeGreaterThanOrEqual(8);
    assertAllKeysAndSafety(cards);

    const heat = findCard(cards, "heat");
    expect(heat?.verdict).toBe("WATCH");
    expect(heat?.isWarning).toBe(true);
    expect(findCard(cards, "fertilizer")?.verdict).toBe("AVOID");
  });

  it("(f) humid foggy 90% night (10h streak at 18 C + fog code 45): disease WATCH with /disease link", () => {
    const payload = makeForecastPayload(
      ANCHOR,
      (idx) => (idx === 0 ? { weatherCode: 45, conditionKey: "fog", min: 14, max: 23 } : {}),
      (hIdx) => ({
        humidityPct: hIdx >= 0 && hIdx < 12 ? 90 : 60,
        tempC: hIdx >= 0 && hIdx < 12 ? 18 : 23,
        weatherCode: hIdx < 6 ? 45 : 2,
      })
    );
    const cards = buildWeatherAdvice({ forecast: payload, crop: "potato", season: "rabi" });
    expect(cards.length).toBeGreaterThanOrEqual(8);
    assertAllKeysAndSafety(cards);

    const disease = findCard(cards, "disease");
    expect(disease?.verdict).toBe("WATCH");
    expect(disease?.actionHref).toBe("/disease");
    expect(disease?.cropNote?.en).toContain("blight");
  });

  it("(g) missing optional fields (et0Mm & soilMoisture0To1cm absent): never fabricates missing metrics", () => {
    const raw = {
      current: {
        time: `${ANCHOR}T09:00`,
        temperature_2m: 22,
        relative_humidity_2m: 48,
        wind_speed_10m: 8,
        weather_code: 0,
      },
      hourly: {
        time: Array.from({ length: 48 }, (_, h) => `${addDays(ANCHOR, Math.floor(h / 24))}T${String(h % 24).padStart(2, "0")}:00`),
        temperature_2m: Array.from({ length: 48 }, () => 22),
        precipitation_probability: Array.from({ length: 48 }, () => 5),
        precipitation: Array.from({ length: 48 }, () => 0),
        wind_speed_10m: Array.from({ length: 48 }, () => 7),
        // soil_moisture_0_to_1cm omitted
      },
      daily: {
        time: makeDaily(ANCHOR).map((d) => d.date),
        weather_code: Array.from({ length: 7 }, () => 0),
        temperature_2m_max: Array.from({ length: 7 }, () => 24),
        temperature_2m_min: Array.from({ length: 7 }, () => 11),
        precipitation_sum: Array.from({ length: 7 }, () => 0),
        precipitation_probability_max: Array.from({ length: 7 }, () => 5),
        // et0_fao_evapotranspiration omitted
      },
    };
    const normalized = normalizeOpenMeteoResponse(raw, `${ANCHOR}T09:00:00Z`);
    expect(normalized).not.toBeNull();
    const cards = buildWeatherAdvice({ forecast: normalized!, crop: null, season: "rabi" });
    expect(cards.length).toBeGreaterThanOrEqual(8);
    const irrigation = findCard(cards, "irrigation");
    expect(irrigation?.reasonKey).not.toContain("Et0");
    expect(irrigation?.params.et0).toBeUndefined();
    expect(irrigation?.params.soil).toBeUndefined();
    assertAllKeysAndSafety(cards);
  });

  it("(h & i) /api/weather returns NEEDS_LOCATION without coords and NO_DATA on upstream error", async () => {
    const emptyReq = new NextRequest("http://localhost:3000/api/weather");
    const emptyRes = await weatherRouteGET(emptyReq);
    const emptyJson = (await emptyRes.json()) as { status: string; data: unknown };
    expect(emptyJson.status).toBe("NEEDS_LOCATION");
    expect(emptyJson.data).toBeNull();

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("upstream failure", { status: 503 })
    );
    const failReq = new NextRequest("http://localhost:3000/api/weather?lat=23.999&lng=77.999");
    const failRes = await weatherRouteGET(failReq);
    const failJson = (await failRes.json()) as { status: string; data: unknown };
    expect(failJson.status).toBe("NO_DATA");
    expect(failJson.data).toBeNull();
    expect(buildWeatherAdvice({ forecast: null })).toEqual([]);
  });
});
