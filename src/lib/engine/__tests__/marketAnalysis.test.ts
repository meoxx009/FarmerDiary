import { describe, expect, it } from "vitest";
import type { PriceSeries } from "../../types";
import { analyzePriceHistory } from "../marketAnalysis";

describe("engine/marketAnalysis", () => {
  it("computes range, seasonal high/low months, gaps, and volatility from observed points", () => {
    const series: PriceSeries = {
      crop: "wheat",
      mandi: "bhopal",
      variety: "Lokwan",
      unit: "INR/quintal",
      source: "Test",
      fetchedAt: "2026-12-05T08:00:00Z",
      demo: true,
      points: [
        { date: "2026-04-10", min: 2100, max: 2250, modal: 2200 },
        { date: "2026-04-11", min: null, max: null, modal: null },
        { date: "2026-05-15", min: 2200, max: 2350, modal: 2300 },
        { date: "2026-11-20", min: 2550, max: 2720, modal: 2650 },
      ],
    };

    const result = analyzePriceHistory(series);
    expect(result.validCount).toBe(3);
    expect(result.totalPoints).toBe(4);
    expect(result.gapCount).toBe(1);
    expect(result.observedLow).toBe(2100);
    expect(result.observedHigh).toBe(2720);
    expect(result.latestModal).toBe(2650);
    expect(result.seasonalLowMonth?.monthKey).toBe("2026-04");
    expect(result.seasonalHighMonth?.monthKey).toBe("2026-11");
    expect(["Medium", "High"]).toContain(result.volatilityLabel);
  });

  it("handles empty or all-null series gracefully", () => {
    const empty = analyzePriceHistory(null);
    expect(empty.validCount).toBe(0);
    expect(empty.observedLow).toBeNull();
    expect(empty.seasonalHighMonth).toBeNull();

    const allGaps = analyzePriceHistory({
      crop: "onion",
      mandi: "indore",
      variety: "Red",
      unit: "INR/quintal",
      source: "Test",
      fetchedAt: "2026-12-05T08:00:00Z",
      demo: true,
      points: [{ date: "2026-12-01", min: null, max: null, modal: null }],
    });
    expect(allGaps.validCount).toBe(0);
    expect(allGaps.gapCount).toBe(1);
    expect(allGaps.observedLow).toBeNull();
  });
});
