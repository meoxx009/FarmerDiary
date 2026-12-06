import type { ConfidenceLevel, PriceSeries } from "../types";

export interface SeasonalMonthStat {
  monthKey: string;
  monthIndex: number;
  year: number;
  avgModal: number;
  sampleCount: number;
}

export interface MarketHistoryAnalysis {
  validCount: number;
  totalPoints: number;
  gapCount: number;
  observedLow: number | null;
  observedHigh: number | null;
  latestModal: number | null;
  latestDate: string | null;
  seasonalHighMonth: SeasonalMonthStat | null;
  seasonalLowMonth: SeasonalMonthStat | null;
  volatilityLabel: ConfidenceLevel;
  cvPct: number;
}

/**
 * Summarizes observed historical mandi data (range, high/low months, volatility, and gaps)
 * strictly from non-null records without interpolating missing dates.
 */
export function analyzePriceHistory(
  series: PriceSeries | null
): MarketHistoryAnalysis {
  if (!series || series.points.length === 0) {
    return {
      validCount: 0,
      totalPoints: 0,
      gapCount: 0,
      observedLow: null,
      observedHigh: null,
      latestModal: null,
      latestDate: null,
      seasonalHighMonth: null,
      seasonalLowMonth: null,
      volatilityLabel: "Low",
      cvPct: 0,
    };
  }

  let observedLow = Number.POSITIVE_INFINITY;
  let observedHigh = Number.NEGATIVE_INFINITY;
  let latestModal: number | null = null;
  let latestDate: string | null = null;
  let gapCount = 0;

  const modals: number[] = [];
  const monthBuckets = new Map<
    string,
    { sum: number; count: number; year: number; monthIndex: number }
  >();

  for (const pt of series.points) {
    if (pt.modal === null || !Number.isFinite(pt.modal) || pt.modal <= 0) {
      gapCount += 1;
      continue;
    }

    const lowVal = pt.min !== null && Number.isFinite(pt.min) ? pt.min : pt.modal;
    const highVal = pt.max !== null && Number.isFinite(pt.max) ? pt.max : pt.modal;

    if (lowVal < observedLow) observedLow = lowVal;
    if (highVal > observedHigh) observedHigh = highVal;
    latestModal = pt.modal;
    latestDate = pt.date;
    modals.push(pt.modal);

    const parts = pt.date.split("-");
    const yearNum = Number(parts[0]);
    const monthNum = Number(parts[1]);
    if (
      parts.length >= 2 &&
      Number.isInteger(yearNum) &&
      Number.isInteger(monthNum) &&
      monthNum >= 1 &&
      monthNum <= 12
    ) {
      const key = `${parts[0]}-${parts[1]}`;
      const existing = monthBuckets.get(key);
      if (existing) {
        existing.sum += pt.modal;
        existing.count += 1;
      } else {
        monthBuckets.set(key, {
          sum: pt.modal,
          count: 1,
          year: yearNum,
          monthIndex: monthNum - 1,
        });
      }
    }
  }

  if (modals.length === 0) {
    return {
      validCount: 0,
      totalPoints: series.points.length,
      gapCount,
      observedLow: null,
      observedHigh: null,
      latestModal: null,
      latestDate: null,
      seasonalHighMonth: null,
      seasonalLowMonth: null,
      volatilityLabel: "Low",
      cvPct: 0,
    };
  }

  const mean = modals.reduce((s, v) => s + v, 0) / modals.length;
  const variance =
    modals.reduce((s, v) => s + (v - mean) * (v - mean), 0) / modals.length;
  const std = Math.sqrt(variance);
  const cv = mean > 0 ? std / mean : 0;
  const cvPct = Number((cv * 100).toFixed(1));

  const volatilityLabel: ConfidenceLevel =
    cv >= 0.12 ? "High" : cv >= 0.05 ? "Medium" : "Low";

  const monthStats: SeasonalMonthStat[] = Array.from(
    monthBuckets.entries()
  ).map(([monthKey, b]) => ({
    monthKey,
    monthIndex: b.monthIndex,
    year: b.year,
    avgModal: Math.round(b.sum / b.count),
    sampleCount: b.count,
  }));

  let seasonalHighMonth: SeasonalMonthStat | null = null;
  let seasonalLowMonth: SeasonalMonthStat | null = null;

  for (const m of monthStats) {
    if (!seasonalHighMonth || m.avgModal > seasonalHighMonth.avgModal) {
      seasonalHighMonth = m;
    }
    if (!seasonalLowMonth || m.avgModal < seasonalLowMonth.avgModal) {
      seasonalLowMonth = m;
    }
  }

  return {
    validCount: modals.length,
    totalPoints: series.points.length,
    gapCount,
    observedLow: Math.round(observedLow),
    observedHigh: Math.round(observedHigh),
    latestModal: Math.round(latestModal ?? 0),
    latestDate,
    seasonalHighMonth,
    seasonalLowMonth,
    volatilityLabel,
    cvPct,
  };
}
