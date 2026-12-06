import { describe, expect, it } from "vitest";
import type { Crop, Expense, PriceSeries, Season } from "@/lib/types";
import {
  ASSUMPTION_LABEL,
  PLANNER_CONFIG,
  computeHorizonMonths,
  computeInputCostRisk,
  computeMarketAccessStorageRisk,
  computeMarketSignal,
  computeOverallRisk,
  computePestDiseaseRisk,
  computePriceRisk,
  computeProfitPotential,
  computeWeatherClimateRisk,
  evaluateSeasonPlan,
  extractDiaryPrefills,
  getYieldReference,
  runSeasonPlanner,
  scoreToRiskBand,
} from "../index";

function makeCrop(overrides: Partial<Crop> & { id: string }): Crop {
  return {
    agmarknetName: overrides.id,
    nameEn: overrides.id,
    nameHi: overrides.id,
    aliases: [],
    category: "cereal",
    seasons: ["rabi"],
    storable: true,
    perishable: false,
    waterNeed: "medium",
    pestPressure: "low",
    rainDependence: "medium",
    unit: "quintal",
    verified: true,
    source: "test fixture",
    ...overrides,
  };
}

function makeSeries(
  crop: string,
  points: ReadonlyArray<{ date: string; modal: number | null }>
): PriceSeries {
  return {
    crop,
    mandi: "bhopal",
    variety: "Standard",
    unit: "INR/quintal",
    points: points.map((p) => ({
      date: p.date,
      min: p.modal !== null ? p.modal - 50 : null,
      max: p.modal !== null ? p.modal + 50 : null,
      modal: p.modal,
    })),
    source: "Test series",
    fetchedAt: "2026-01-15T09:30:00+05:30",
    demo: true,
  };
}

describe("C6 Season Planner engine", () => {
  it("labels every assumption in planner.config.ts explicitly", () => {
    expect(ASSUMPTION_LABEL).toBe("our assumption, to be tuned by backtest");
    expect(PLANNER_CONFIG.categoryWeights.assumption).toBe(ASSUMPTION_LABEL);
    expect(PLANNER_CONFIG.riskBands.assumption).toBe(ASSUMPTION_LABEL);
    expect(PLANNER_CONFIG.riskPreferenceLambda.assumption).toBe(ASSUMPTION_LABEL);
    expect(PLANNER_CONFIG.marketSignal.assumption).toBe(ASSUMPTION_LABEL);
    expect(PLANNER_CONFIG.priceRisk.assumption).toBe(ASSUMPTION_LABEL);
    expect(PLANNER_CONFIG.weatherRisk.assumption).toBe(ASSUMPTION_LABEL);
    expect(PLANNER_CONFIG.pestRisk.assumption).toBe(ASSUMPTION_LABEL);
    expect(PLANNER_CONFIG.inputCostRisk.assumption).toBe(ASSUMPTION_LABEL);
    expect(PLANNER_CONFIG.marketAccessStorageRisk.assumption).toBe(ASSUMPTION_LABEL);
  });

  it("maps risk bands strictly at 33/34 and 66/67 boundaries", () => {
    expect(scoreToRiskBand(0)).toBe("Low");
    expect(scoreToRiskBand(33)).toBe("Low");
    expect(scoreToRiskBand(34)).toBe("Medium");
    expect(scoreToRiskBand(66)).toBe("Medium");
    expect(scoreToRiskBand(67)).toBe("High");
    expect(scoreToRiskBand(100)).toBe("High");
  });

  it("re-normalises category weights when categories are missing and flags < 50% coverage", () => {
    const price = computePriceRisk(null); // missing (0.30)
    const pest = computePestDiseaseRisk(null); // missing (0.15)
    const inputCost = computeInputCostRisk({
      expectedYieldPerAcre: null,
      costPerAcre: null,
      marketRange: null,
    }); // missing (0.15)
    const weather = computeWeatherClimateRisk(
      makeCrop({ id: "w", waterNeed: "low", rainDependence: null }),
      "irrigated"
    ); // score 20, weight 0.25
    const market = computeMarketAccessStorageRisk({
      crop: makeCrop({ id: "w", storable: true, perishable: false }),
      reportingMandisCount30d: 5,
    }); // score 18 - 10 = 8, weight 0.15

    // Available weights: 0.25 + 0.15 = 0.40 (< 0.50 -> Low data: indicative only)
    const partial = computeOverallRisk([price, weather, pest, inputCost, market]);
    expect(partial.coverage).toBeCloseTo(0.4, 4);
    expect(partial.coveragePct).toBeCloseTo(40, 1);
    expect(partial.lowDataLabel).toBe("Low data: indicative only");

    const wWeather = partial.categories.find((c) => c.id === "weatherClimate");
    const wMarket = partial.categories.find((c) => c.id === "marketAccessStorage");
    expect(wWeather?.effectiveWeight).toBeCloseTo(0.25 / 0.4, 4);
    expect(wMarket?.effectiveWeight).toBeCloseTo(0.15 / 0.4, 4);
    // Weighted sum: 20 * 0.625 + 8 * 0.375 = 12.5 + 3 = 15.5 -> 16
    expect(partial.overall).toBe(16);

    // Add price (weight 0.30) -> coverage = 0.70 (>= 0.50 -> no lowDataLabel)
    const twoYearSeries = makeSeries("w", [
      { date: "2024-01-10", modal: 2000 },
      { date: "2024-02-10", modal: 2000 },
    ]);
    const availablePrice = computePriceRisk(twoYearSeries);
    const higherCov = computeOverallRisk([
      availablePrice,
      weather,
      pest,
      inputCost,
      market,
    ]);
    expect(higherCov.coverage).toBeCloseTo(0.7, 4);
    expect(higherCov.lowDataLabel).toBeNull();
  });

  it("forces method fallback and confidence Low when < 2 prior harvest years exist", () => {
    const shortSeries = makeSeries("maize", [
      { date: "2025-12-01", modal: 2100 },
      { date: "2025-12-05", modal: 2120 },
      { date: "2025-12-10", modal: 2150 },
      { date: "2025-12-15", modal: 2160 },
      { date: "2025-12-20", modal: 2180 },
      { date: "2026-01-05", modal: 2200 },
    ]);

    const signal = computeMarketSignal({
      cropId: "maize",
      planningSeason: "zaid",
      todayIso: "2026-01-15",
      series: shortSeries,
      mspRecord: null,
    });

    expect(signal.priorSeasons).toBe(0);
    expect(signal.method).toBe("trend baseline, limited history");
    expect(signal.confidence).toBe("Low");
    expect(signal.range).not.toBeNull();
    expect(signal.historyLabel).toBe("History: 6 days");
    expect(signal.msp.label).toBe("MSP not loaded");
    expect(signal.msp.note).toBe("Price support reference");
  });

  it("applies horizon > 3m Medium cap and < 3 prior seasons Low cap", () => {
    // Construct >= 180 daily points spanning 3 May-June windows (2023, 2024, 2025)
    const points: Array<{ date: string; modal: number }> = [];
    for (const year of [2023, 2024, 2025]) {
      for (const month of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        for (const day of [5, 15, 25]) {
          points.push({
            date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
            modal: 2200 + (month === 5 || month === 6 ? 200 : 0),
          });
        }
      }
    }
    const longSeries = makeSeries("wheat", points);
    expect(longSeries.points.length).toBe(90);

    // Add more records so historyDays >= 180
    const extraPoints = [...points];
    for (let i = 1; i <= 100; i += 1) {
      const m = ((i - 1) % 4) + 7;
      const d = ((i - 1) % 25) + 1;
      extraPoints.push({
        date: `2025-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        modal: 2200,
      });
    }
    const denseSeries = makeSeries("wheat", extraPoints);

    // Planning Zaid (harvest May-Jun):
    // From 2026-01-15 -> 4 months > 3 -> capped to Medium!
    expect(computeHorizonMonths("2026-01-15", [5, 6])).toBe(4);
    const capped = computeMarketSignal({
      cropId: "wheat",
      planningSeason: "zaid",
      todayIso: "2026-01-15",
      series: denseSeries,
    });
    expect(capped.priorSeasons).toBe(3);
    expect(capped.method).toBe("seasonal history");
    expect(capped.confidence).toBe("Medium");
    expect(capped.horizonCapped).toBe(true);

    // From 2026-02-15 -> 3 months <= 3 -> uncapped High!
    expect(computeHorizonMonths("2026-02-15", [5, 6])).toBe(3);
    const uncapped = computeMarketSignal({
      cropId: "wheat",
      planningSeason: "zaid",
      todayIso: "2026-02-15",
      series: denseSeries,
    });
    expect(uncapped.confidence).toBe("High");
    expect(uncapped.horizonCapped).toBe(false);

    // Only 2 prior seasons -> capped at Low even with short horizon
    const twoYearsPoints = extraPoints.filter((p) => !p.date.startsWith("2023-"));
    const twoYearCap = computeMarketSignal({
      cropId: "wheat",
      planningSeason: "zaid",
      todayIso: "2026-02-15",
      series: makeSeries("wheat", twoYearsPoints),
    });
    expect(twoYearCap.priorSeasons).toBe(2);
    expect(twoYearCap.method).toBe("seasonal history");
    expect(twoYearCap.confidence).toBe("Low");
  });

  it("never produces a confident score for unverified/unknown attributes and tags General guidance", () => {
    const unknownCrop = makeCrop({
      id: "unverified_crop",
      storable: null,
      perishable: null,
      waterNeed: null,
      pestPressure: null,
      verified: false,
    });

    const wNull = computeWeatherClimateRisk(unknownCrop, "rainfed");
    const pNull = computePestDiseaseRisk(unknownCrop);
    const mUnknown = computeMarketAccessStorageRisk({
      crop: unknownCrop,
      reportingMandisCount30d: 4,
    });

    expect(wNull.score).toBeNull();
    expect(wNull.basis).toBe("Not enough data");
    expect(pNull.score).toBeNull();
    expect(pNull.basis).toBe("Not enough data");

    expect(mUnknown.lowConfidence).toBe(true);
    expect(mUnknown.basis).toBe("General guidance (not verified)");

    const unverifiedWater = makeCrop({
      id: "draft_crop",
      waterNeed: "high",
      pestPressure: "medium",
      storable: null,
      perishable: null,
      verified: false,
    });
    expect(computeWeatherClimateRisk(unverifiedWater, "rainfed").basis).toBe(
      "General guidance (not verified)"
    );
    expect(computeWeatherClimateRisk(unverifiedWater, "rainfed").lowConfidence).toBe(
      true
    );
    expect(computePestDiseaseRisk(unverifiedWater).basis).toBe(
      "General guidance (not verified)"
    );
  });

  it("returns status needs_inputs without yield/cost, never invents numbers, and never omits ranges", () => {
    const missing = computeProfitPotential({
      areaAcres: 3,
      expectedYieldPerAcre: undefined,
      costPerAcre: 10000,
      marketRange: { low: 2000, high: 2400 },
    });
    expect(missing.status).toBe("needs_inputs");
    expect(missing.expectedYieldPerAcre).toBeNull();

    // Verify no function emits "will earn" and profit ready outputs strictly use ranges
    const ready = computeProfitPotential({
      areaAcres: 2,
      expectedYieldPerAcre: 10,
      costPerAcre: 8000,
      marketRange: { low: 2000, high: 2400 },
    });
    expect(ready.status).toBe("ready");
    if (ready.status === "ready") {
      expect(ready.perAcreRange).toEqual({ low: 12000, high: 16000 });
      expect(ready.totalRange).toEqual({ low: 24000, high: 32000 });
      expect(ready.marginRange.low).toBeLessThanOrEqual(ready.marginRange.high);
    }
  });

  it("guards zero and empty inputs against NaN and Infinity", () => {
    expect(
      computeProfitPotential({
        areaAcres: 0,
        expectedYieldPerAcre: 10,
        costPerAcre: 0,
        marketRange: { low: 2000, high: 2400 },
      }).status
    ).toBe("invalid_area");

    const zeroCost = computeProfitPotential({
      areaAcres: 2,
      expectedYieldPerAcre: 10,
      costPerAcre: 0,
      marketRange: { low: 2000, high: 2400 },
    });
    expect(zeroCost.status).toBe("ready");
    if (zeroCost.status === "ready") {
      expect(zeroCost.marginRange).toEqual({ low: 100, high: 100 });
    }

    const zeroPrice = computeProfitPotential({
      areaAcres: 2,
      expectedYieldPerAcre: 10,
      costPerAcre: 5000,
      marketRange: { low: 0, high: 0 },
    });
    expect(zeroPrice.status).toBe("no_market_data");

    const zeroPriceRisk = computePriceRisk(
      makeSeries("zero", [
        { date: "2025-01-10", modal: 0 },
        { date: "2025-02-10", modal: null },
      ])
    );
    expect(zeroPriceRisk.score).toBeNull();
  });

  it("extracts Dexie diary prefills tagged from your diary and returns null for empty yield reference", () => {
    const seasons: ReadonlyArray<Season> = [
      {
        id: "s1",
        name: "Rabi Wheat 2025-26",
        crop: "wheat",
        seasonType: "rabi",
        year: "2025-26",
        areaAcres: 4,
        expectedYieldQtl: 64,
        totalSeasonCost: 48000,
        createdAt: "2026-03-01T00:00:00Z",
      },
    ];
    const expenses: ReadonlyArray<Expense> = [
      {
        id: "e1",
        seasonId: "s1",
        crop: "wheat",
        category: "cultivation",
        amount: 20000,
        date: "2025-11-10",
      },
      {
        id: "e2",
        seasonId: "s1",
        crop: "wheat",
        category: "harvesting",
        amount: 24000,
        date: "2026-03-20",
      },
    ];

    const prefills = extractDiaryPrefills(seasons, expenses, ["wheat", "soybean"]);
    const wheatPrefill = prefills.get("wheat");
    expect(wheatPrefill).toEqual({
      cropId: "wheat",
      seasonName: "Rabi Wheat 2025-26",
      tag: "from your diary",
      expectedYieldPerAcre: 16,
      yieldSource: "diary",
      costPerAcre: 11000, // uses actual expenses 44,000 / 4 acres
      costSource: "diary",
    });
    expect(prefills.get("soybean")).toBeUndefined();
    expect(getYieldReference("wheat", "mp", "bhopal")).toBeNull();
  });

  it("matches hand-computed golden test numbers and shifts rankScore ordering with riskPreference", () => {
    // Exact 3-crop setup for Zaid 2026 (harvest months May-Jun), today = 2026-01-15:
    // Crop A ("golden_a"): balanced/low risk, mid profit = 15,500/acre -> potentialIndex = 71.6
    // Crop B ("golden_b"): high risk, highest profit = 18,000/acre -> potentialIndex = 95
    // Crop C ("golden_c"): baseline lowest profit = 10,000/acre -> potentialIndex = 20
    const cropA = makeCrop({
      id: "golden_a",
      waterNeed: "low",
      rainDependence: null,
      pestPressure: "low",
      storable: true,
      perishable: false,
      verified: true,
    });
    const cropB = makeCrop({
      id: "golden_b",
      waterNeed: "high",
      rainDependence: "high",
      pestPressure: "high",
      storable: false,
      perishable: true,
      verified: true,
    });
    const cropC = makeCrop({
      id: "golden_c",
      waterNeed: "medium",
      rainDependence: null,
      pestPressure: "medium",
      storable: true,
      perishable: false,
      verified: true,
    });

    // Series A: 5 monthly points in May/Jun across 2023, 2024, 2025:
    // Sorted = [2100, 2200, 2350, 2500, 2600] -> P25 = 2200, P75 = 2500 (mid = 2350).
    // Monthly means = [2100, 2200, 2350, 2500, 2600] -> mean = 2350, stdDev ≈ 184.39,
    // cv ≈ 0.07846 -> cvNorm = (0.07846 - 0.05) / 0.30 = 0.09488 -> priceScore = Math.round(6.167) = 6.
    const seriesA = makeSeries("golden_a", [
      { date: "2023-05-10", modal: 2100 },
      { date: "2023-06-10", modal: 2200 },
      { date: "2024-05-10", modal: 2350 },
      { date: "2024-06-10", modal: 2500 },
      { date: "2025-05-10", modal: 2600 },
    ]);

    // Series B: harvest window [2600, 2800, 3200, 3600, 3800] -> P25 = 2800, P75 = 3600 (mid = 3200).
    // Plus volatile off-season drops in Nov 2024 & Feb 2025 to create high price risk.
    const seriesB = makeSeries("golden_b", [
      { date: "2023-05-10", modal: 2600 },
      { date: "2023-06-10", modal: 2800 },
      { date: "2024-05-10", modal: 3200 },
      { date: "2024-06-10", modal: 3600 },
      { date: "2024-11-10", modal: 1800 }, // large drop (>= 50%)
      { date: "2025-02-10", modal: 3400 },
      { date: "2025-05-10", modal: 3800 },
      { date: "2025-11-10", modal: 1900 }, // another large drop (50%)
    ]);

    // Series C: harvest window [1600, 1700, 1800, 1900, 2000] -> P25 = 1700, P75 = 1900 (mid = 1800).
    const seriesC = makeSeries("golden_c", [
      { date: "2023-05-10", modal: 1600 },
      { date: "2023-06-10", modal: 1700 },
      { date: "2024-05-10", modal: 1800 },
      { date: "2024-06-10", modal: 1900 },
      { date: "2025-05-10", modal: 2000 },
    ]);

    const dataset = {
      byCropId: {
        golden_a: {
          crop: cropA,
          series: seriesA,
          msp: null,
          reportingMandisCount30d: 5, // 18 - 10 = 8
        },
        golden_b: {
          crop: cropB,
          series: seriesB,
          msp: null,
          reportingMandisCount30d: 1, // 60 + 25 = 85
        },
        golden_c: {
          crop: cropC,
          series: seriesC,
          msp: null,
          reportingMandisCount30d: 3, // 30 - 10 = 20
        },
      },
    };

    const baseInput = {
      today: "2026-01-15",
      planningSeason: "zaid" as const,
      state: "mp",
      district: "bhopal",
      area: 2,
      unit: "hectare" as const, // 2 * 2.47105381 = 4.94210762 acres
      water: "rainfed" as const,
      crops: [
        { cropId: "golden_a", expectedYieldPerAcre: 10, costPerAcre: 8000 }, // rev mid 23500 - 8000 = 15500
        { cropId: "golden_b", expectedYieldPerAcre: 10, costPerAcre: 14000 }, // rev mid 32000 - 14000 = 18000
        { cropId: "golden_c", expectedYieldPerAcre: 10, costPerAcre: 8000 }, // rev mid 18000 - 8000 = 10000
      ],
    };

    const lowPref = evaluateSeasonPlan(
      { ...baseInput, riskPreference: "low" },
      dataset
    );
    const highPref = evaluateSeasonPlan(
      { ...baseInput, riskPreference: "high" },
      dataset
    );

    const resALow = lowPref.crops.find((c) => c.cropId === "golden_a")!;
    expect(resALow.market.range).toEqual({ low: 2200, high: 2500 });
    expect(resALow.market.method).toBe("seasonal history");
    expect(resALow.market.confidence).toBe("Medium"); // horizon 4m caps High -> Medium
    expect(resALow.profit.status).toBe("ready");
    if (resALow.profit.status === "ready") {
      expect(resALow.profit.perAcreRange).toEqual({ low: 14000, high: 17000 });
      expect(resALow.profit.totalRange).toEqual({
        low: Math.round(14000 * 2 * PLANNER_CONFIG.hectareToAcre.value),
        high: Math.round(17000 * 2 * PLANNER_CONFIG.hectareToAcre.value),
      });
    }
    // Crop A category scores: price 6, weather 35, pest 22, inputCost 15, market 8
    // Weighted overall = 6*0.3 + 35*0.25 + 22*0.15 + 15*0.15 + 8*0.15 = 17.3 -> 17 (Low)
    expect(resALow.risk.overall).toBe(17);
    expect(resALow.risk.band).toBe("Low");
    expect(resALow.potentialIndex).toBeCloseTo(71.6, 1);

    // Risk preference reverses #1 and #2!
    // Under "low" risk aversion (lambda 0.8), safer Crop A beats riskier Crop B.
    expect(lowPref.crops[0]?.cropId).toBe("golden_a");
    expect(lowPref.crops[1]?.cropId).toBe("golden_b");

    // Under "high" risk tolerance (lambda 0.2), higher-potential Crop B beats Crop A.
    expect(highPref.crops[0]?.cropId).toBe("golden_b");
    expect(highPref.crops[1]?.cropId).toBe("golden_a");

    // Ensure no string contains "will earn"
    expect(JSON.stringify(lowPref).toLowerCase()).not.toContain("will earn");
  });

  it("runs end-to-end in demo mode via runSeasonPlanner using season & data adapters", async () => {
    const out = await runSeasonPlanner(
      {
        today: "2026-01-15",
        state: "mp",
        district: "bhopal",
        area: 4,
        unit: "acre",
        water: "mixed",
        riskPreference: "balanced",
        crops: [{ cropId: "moong" }, { cropId: "tomato", expectedYieldPerAcre: 60, costPerAcre: 30000 }],
      },
      { mode: "demo" }
    );

    expect(out.planningSeason).toBe("zaid");
    expect(out.crops).toHaveLength(2);
    expect(out.crops[0]?.rank).toBe(1);
    expect(out.crops[1]?.rank).toBe(2);
    expect(out.crops.find((c) => c.cropId === "moong")?.profit.status).toBe(
      "needs_inputs"
    );
    expect(out.crops.find((c) => c.cropId === "tomato")?.profit.status).toBe(
      "ready"
    );
  });

  it("excludes real price risk when < 14 days and uses Open-Meteo weather forecast when provided", () => {
    const sparseRealSeries: PriceSeries = {
      ...makeSeries("wheat", [
        { date: "2026-11-01", modal: 2400 },
        { date: "2026-11-10", modal: 2450 },
      ]),
      demo: false,
    };
    const sparseRisk = computePriceRisk(sparseRealSeries);
    expect(sparseRisk.score).toBeNull();
    expect(sparseRisk.basis).toBe("Not enough data");

    const fourteenPlusReal: PriceSeries = {
      ...makeSeries(
        "wheat",
        Array.from({ length: 15 }, (_, idx) => ({
          date: `2026-11-${String(idx + 1).padStart(2, "0")}`,
          modal: 2400 + (idx % 3) * 150,
        }))
      ),
      demo: false,
    };
    const dailyRisk = computePriceRisk(fourteenPlusReal);
    expect(dailyRisk.score).not.toBeNull();
    expect(dailyRisk.basis).toBe("Our calculation from price history");

    const wheatCrop = makeCrop({ id: "wheat", waterNeed: "medium" });
    const weatherWithAlerts = computeWeatherClimateRisk(wheatCrop, "rainfed", {
      lat: 23.25,
      lon: 77.41,
      source: "Open-Meteo",
      fetchedAt: "2026-12-06T09:00:00Z",
      demo: false,
      days: [
        {
          date: "2026-12-06",
          tempMinC: 18,
          tempMaxC: 39,
          rainMm: 14,
          rainProbPct: 75,
          humidityPct: 60,
          windKmh: 24,
          condition: "rain",
          riskFlag: "rain",
        },
      ],
    });
    expect(weatherWithAlerts.basis).toBe("Our calculation from weather forecast");
    expect(weatherWithAlerts.score).not.toBeNull();
  });
});
