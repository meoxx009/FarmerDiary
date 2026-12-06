import { describe, expect, it } from "vitest";
import type { WeatherForecast } from "../../types";
import { deriveWeatherAdvice } from "../weatherAdvice";

function makeForecast(
  overrides: Partial<WeatherForecast["days"][number]>
): WeatherForecast {
  return {
    lat: 23.25,
    lon: 77.41,
    source: "Open-Meteo",
    fetchedAt: "2026-12-05T09:00:00Z",
    demo: false,
    days: [
      {
        date: "2026-12-05",
        tempMinC: 14,
        tempMaxC: 27,
        rainMm: 0,
        rainProbPct: 10,
        humidityPct: 50,
        windKmh: 10,
        condition: "clear",
        ...overrides,
      },
    ],
  };
}

describe("engine/weatherAdvice", () => {
  it("flags Avoid spraying today on high wind or rain and attaches source", () => {
    const forecast = makeForecast({ windKmh: 24, rainProbPct: 60 });
    const advice = deriveWeatherAdvice({
      crop: "wheat",
      season: "rabi",
      forecast,
    });
    expect(advice.some((a) => a.titleEn === "Avoid spraying today")).toBe(true);
    expect(advice.every((a) => a.source === "General guidance")).toBe(true);
  });

  it("flags Plan harvest and drainage on heavy rain and includes crop-specific rules", () => {
    const forecast = makeForecast({ rainMm: 18, rainProbPct: 80, condition: "rain" });
    const advice = deriveWeatherAdvice({
      crop: "soybean",
      season: "kharif",
      forecast,
    });
    expect(advice.some((a) => a.titleEn === "Plan harvest and drainage")).toBe(
      true
    );
    expect(
      advice.some((a) => a.id === "rule-soybean-kharif-drainage")
    ).toBe(true);
  });

  it("flags Check irrigation timing on hot and dry forecast", () => {
    const forecast = makeForecast({
      tempMaxC: 39,
      humidityPct: 35,
      condition: "heat",
    });
    const advice = deriveWeatherAdvice({
      crop: "wheat",
      season: "rabi",
      forecast,
    });
    expect(advice.some((a) => a.titleEn === "Check irrigation timing")).toBe(
      true
    );
  });

  it("changes returned crop-specific rules when crop or season changes", () => {
    const humid = makeForecast({ humidityPct: 80, condition: "partly_cloudy" });
    const wheatRabi = deriveWeatherAdvice({
      crop: "wheat",
      season: "rabi",
      forecast: humid,
    });
    const onionKharif = deriveWeatherAdvice({
      crop: "onion",
      season: "kharif",
      forecast: humid,
    });

    expect(wheatRabi.some((a) => a.id === "rule-wheat-rabi-humidity")).toBe(
      true
    );
    expect(onionKharif.some((a) => a.id === "rule-wheat-rabi-humidity")).toBe(
      false
    );
    expect(
      onionKharif.some((a) => a.id === "rule-onion-storage-humidity")
    ).toBe(true);
  });
});
