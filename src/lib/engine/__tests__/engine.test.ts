import { describe, expect, it } from "vitest";
import { getHistory } from "@/lib/data/prices";
import type { PriceSeries } from "@/lib/types";
import {
  backtest,
  calculateProfitBreakdown,
  computeTotalProfit,
  computeTransportPerQtl,
  evaluateDecision,
  forecastSeries,
  netPerQuintal,
} from "../index";

describe("netPrice engine", () => {
  it("computes exact netPerQuintal with decimal percentages and per-qtl deductions", () => {
    const result = netPerQuintal({
      price: 2000,
      commissionPct: 0.02,
      mandiFeePct: 0.01,
      shrinkagePct: 0.01,
      transportPerQtl: 100,
      loadingPerQtl: 20,
    });
    expect(result).toBe(1800);
  });

  it("converts manual trip transport cost to per-quintal and guards quantity <= 0", () => {
    expect(computeTransportPerQtl(1000, 10)).toBe(100);
    expect(computeTransportPerQtl(1000, 0)).toBe(0);
    expect(computeTransportPerQtl(1000, -5)).toBe(0);
  });

  it("computes totalProfit = net * quantity - seasonCost with separate selling otherPerQtl", () => {
    expect(computeTotalProfit(1800, 10, 5000)).toBe(13000);

    const breakdown = calculateProfitBreakdown({
      price: 2000,
      quantity: 10,
      commissionPct: 0.02,
      mandiFeePct: 0.01,
      shrinkagePct: 0.01,
      tripTransportTotal: 1000,
      loadingPerQtl: 20,
      otherPerQtl: 10,
      seasonCost: 5000,
    });
    expect(breakdown.validQuantity).toBe(true);
    expect(breakdown.transportPerQtl).toBe(100);
    expect(breakdown.netPerQuintal).toBe(1790);
    expect(breakdown.totalProfit).toBe(12900);

    const zeroQty = calculateProfitBreakdown({
      price: 2000,
      quantity: 0,
      tripTransportTotal: 1000,
      seasonCost: 5000,
    });
    expect(zeroQty.validQuantity).toBe(false);
    expect(zeroQty.transportPerQtl).toBe(0);
    expect(zeroQty.totalProfit).toBe(-5000);
  });
});

describe("decision engine", () => {
  it("never recommends STORE for perishable crops", () => {
    const decision = evaluateDecision({
      crop: { id: "tomato", storable: false },
      quantity: 20,
      currentMandi: { name: "Bhopal", netPerQuintal: 1500 },
      otherMandis: [{ name: "Sehore", netPerQuintal: 1480 }],
      forecastAfterStorage: {
        low: 2100,
        mid: 2400,
        high: 2700,
        confidence: "High",
        reason: "Synthetic upward test",
      },
      storageCostPerQtl: 50,
      storageMonths: 1,
    });
    expect(decision.outcome).not.toBe("STORE");
    expect(decision.outcome).toBe("SELL_NOW");
    expect(decision.reason).toContain("Storage suitability not verified for this crop");
  });

  it("never recommends STORE when storable is null or perishable is true", () => {
    const unknownStore = evaluateDecision({
      crop: { id: "coconut", storable: null, perishable: false },
      quantity: 10,
      currentMandi: { name: "Nagpur", netPerQuintal: 2000 },
      otherMandis: [],
      forecastAfterStorage: {
        low: 2600,
        mid: 2800,
        high: 3000,
        confidence: "High",
        reason: "Synthetic upward test",
      },
      storageCostPerQtl: 50,
      storageMonths: 1,
    });
    expect(unknownStore.outcome).not.toBe("STORE");
    expect(unknownStore.outcome).toBe("SELL_NOW");
    expect(unknownStore.reason).toBe("Storage suitability not verified for this crop");

    const explicitPerishable = evaluateDecision({
      crop: { id: "ginger", storable: true, perishable: true },
      quantity: 10,
      currentMandi: { name: "Bhopal", netPerQuintal: 2000 },
      otherMandis: [],
      forecastAfterStorage: {
        low: 2600,
        mid: 2800,
        high: 3000,
        confidence: "High",
        reason: "Synthetic upward test",
      },
      storageCostPerQtl: 50,
      storageMonths: 1,
    });
    expect(explicitPerishable.outcome).toBe("SELL_NOW");
    expect(explicitPerishable.reason).toBe("Storage suitability not verified for this crop");
  });

  it("handles quantity <= 0 safely without STORE or NaN", () => {
    const decision = evaluateDecision({
      crop: { id: "wheat", storable: true },
      quantity: 0,
      currentMandi: { name: "Bhopal", netPerQuintal: 2300 },
      otherMandis: [{ name: "Indore", netPerQuintal: 2600 }],
      forecastAfterStorage: {
        low: 2700,
        mid: 2800,
        high: 2900,
        confidence: "High",
        reason: "Test",
      },
    });
    expect(decision.outcome).toBe("SELL_NOW");
    expect(decision.confidence).toBe("Low");
    expect(Number.isFinite(decision.expectedRange.low)).toBe(true);
  });

  it("selects SELL_AT_OTHER_MANDI when net beats current by > minGainPct", () => {
    const decision = evaluateDecision({
      crop: { id: "wheat", storable: true },
      quantity: 25,
      currentMandi: { name: "Bhopal", netPerQuintal: 2200 },
      otherMandis: [
        { name: "Sehore", netPerQuintal: 2230 }, // +1.36% (< 2%)
        { name: "Indore", netPerQuintal: 2320 }, // +5.45% (> 2%)
      ],
      forecastAfterStorage: null,
    });
    expect(decision.outcome).toBe("SELL_AT_OTHER_MANDI");
    expect(decision.targetMandi).toBe("Indore");
  });

  it("downgrades STORE confidence to Low when mid passes break-even but range low fails", () => {
    const decision = evaluateDecision({
      crop: { id: "wheat", storable: true },
      quantity: 30,
      currentMandi: { name: "Bhopal", netPerQuintal: 2400 },
      otherMandis: [],
      forecastAfterStorage: {
        low: 2430, // below break-even (2400 + 80 + ~14 = 2494)
        mid: 2580, // above break-even
        high: 2710,
        confidence: "High",
        reason: "Moderate upside",
      },
      storageCostPerQtl: 80,
      storageMonths: 1,
      annualInterestRate: 0.07,
    });
    expect(decision.outcome).toBe("STORE");
    expect(decision.confidence).toBe("Low");
    expect(decision.assumptions.some((a) => a.includes("7.0% p.a."))).toBe(true);
  });

  it("preserves forecast confidence when both mid and range low beat break-even", () => {
    const decision = evaluateDecision({
      crop: { id: "wheat", storable: true },
      quantity: 30,
      currentMandi: { name: "Bhopal", netPerQuintal: 2300 },
      otherMandis: [],
      forecastAfterStorage: {
        low: 2520,
        mid: 2620,
        high: 2720,
        confidence: "High",
        reason: "Strong seasonal rebound",
      },
      storageCostPerQtl: 80,
      storageMonths: 2,
    });
    expect(decision.outcome).toBe("STORE");
    expect(decision.confidence).toBe("High");
  });
});

describe("forecast engine", () => {
  it("always returns a range with low <= high (never a single point) and factual reason", async () => {
    const series = await getHistory("wheat", "bhopal", 6, "demo");
    expect(series).not.toBeNull();
    if (!series) return;

    const forecast = forecastSeries(series, 7);
    expect(forecast.days).toHaveLength(7);
    for (const day of forecast.days) {
      expect(day.low).toBeLessThan(day.high);
      expect(day.low).toBeGreaterThanOrEqual(0);
    }
    expect(forecast.reason.length).toBeGreaterThan(10);
    expect(forecast.pastAccuracyMape).toBeNull();
  });

  it("assigns High confidence only for >=150 low-CV points and runs rolling-origin backtest", async () => {
    const longSeries = await getHistory("wheat", "bhopal", 13, "demo");
    expect(longSeries).not.toBeNull();
    if (!longSeries) return;

    const forecast = forecastSeries(longSeries, 7);
    expect(forecast.confidence).toBe("High");

    const bt = backtest(longSeries, 7);
    expect(bt.evaluatedOrigins).toBeGreaterThan(10);
    expect(bt.mape).not.toBeNull();
  });

  it("returns Low confidence and Abhi data nahi mila when series has insufficient data", () => {
    const emptySeries: PriceSeries = {
      crop: "wheat",
      mandi: "bhopal",
      variety: "Lokwan",
      unit: "INR/quintal",
      points: [{ date: "2026-12-05", min: 2400, max: 2500, modal: 2450 }],
      source: "Test",
      fetchedAt: "2026-12-05T09:00:00+05:30",
      demo: true,
    };

    const forecast = forecastSeries(emptySeries, 7);
    expect(forecast.days).toHaveLength(0);
    expect(forecast.confidence).toBe("Low");
    expect(forecast.reason).toBe("Abhi data nahi mila");

    const bt = backtest(emptySeries, 7);
    expect(bt.mape).toBeNull();
    expect(bt.statusLabel).toBe("Past accuracy: not yet measured");
  });
});
