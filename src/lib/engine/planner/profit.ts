import { PLANNER_CONFIG } from "./planner.config";
import type {
  AreaUnit,
  InputValueSource,
  MarketSignalResult,
  NumericRange,
  ProfitPotentialResult,
} from "./types";

export function toAcres(area: number, unit: AreaUnit): number {
  if (!Number.isFinite(area) || area <= 0) return 0;
  return unit === "hectare"
    ? area * PLANNER_CONFIG.hectareToAcre.value
    : area;
}

function roundRange(low: number, high: number): NumericRange {
  return {
    low: Math.round(low),
    high: Math.round(high),
  };
}

/**
 * Computes per-acre and total profit RANGES only when yield and cost are supplied.
 * Never invents missing yield/cost and never returns a single scalar profit promise.
 */
export function computeProfitPotential(params: {
  areaAcres: number;
  expectedYieldPerAcre: number | null | undefined;
  costPerAcre: number | null | undefined;
  yieldSource?: InputValueSource;
  costSource?: InputValueSource;
  marketRange: NumericRange | null;
}): ProfitPotentialResult {
  const {
    areaAcres,
    expectedYieldPerAcre,
    costPerAcre,
    yieldSource = "user",
    costSource = "user",
    marketRange,
  } = params;

  if (!Number.isFinite(areaAcres) || areaAcres <= 0) {
    return {
      status: "invalid_area",
      areaAcres: 0,
      expectedYieldPerAcre:
        typeof expectedYieldPerAcre === "number" &&
        Number.isFinite(expectedYieldPerAcre)
          ? expectedYieldPerAcre
          : null,
      costPerAcre:
        typeof costPerAcre === "number" && Number.isFinite(costPerAcre)
          ? costPerAcre
          : null,
      yieldSource,
      costSource,
    };
  }

  const hasValidYield =
    typeof expectedYieldPerAcre === "number" &&
    Number.isFinite(expectedYieldPerAcre) &&
    expectedYieldPerAcre > 0;
  const hasValidCost =
    typeof costPerAcre === "number" &&
    Number.isFinite(costPerAcre) &&
    costPerAcre >= 0;

  if (!hasValidYield || !hasValidCost) {
    return {
      status: "needs_inputs",
      areaAcres,
      expectedYieldPerAcre: hasValidYield ? expectedYieldPerAcre : null,
      costPerAcre: hasValidCost ? costPerAcre : null,
      yieldSource: hasValidYield ? yieldSource : undefined,
      costSource: hasValidCost ? costSource : undefined,
    };
  }

  if (
    !marketRange ||
    !Number.isFinite(marketRange.low) ||
    !Number.isFinite(marketRange.high) ||
    marketRange.low <= 0 ||
    marketRange.high <= 0
  ) {
    return {
      status: "no_market_data",
      areaAcres,
      expectedYieldPerAcre,
      costPerAcre,
      yieldSource,
      costSource,
    };
  }

  const lowRevPerAcre = expectedYieldPerAcre * marketRange.low;
  const highRevPerAcre = expectedYieldPerAcre * marketRange.high;
  const lowProfitPerAcre = lowRevPerAcre - costPerAcre;
  const highProfitPerAcre = highRevPerAcre - costPerAcre;

  const marginLow =
    lowRevPerAcre > 0
      ? Number(((lowProfitPerAcre / lowRevPerAcre) * 100).toFixed(1))
      : 0;
  const marginHigh =
    highRevPerAcre > 0
      ? Number(((highProfitPerAcre / highRevPerAcre) * 100).toFixed(1))
      : 0;

  return {
    status: "ready",
    areaAcres,
    expectedYieldPerAcre,
    costPerAcre,
    yieldSource,
    costSource,
    perAcreRevenueRange: roundRange(lowRevPerAcre, highRevPerAcre),
    perAcreRange: roundRange(lowProfitPerAcre, highProfitPerAcre),
    totalRevenueRange: roundRange(
      lowRevPerAcre * areaAcres,
      highRevPerAcre * areaAcres
    ),
    totalRange: roundRange(
      lowProfitPerAcre * areaAcres,
      highProfitPerAcre * areaAcres
    ),
    marginRange: {
      low: Math.min(marginLow, marginHigh),
      high: Math.max(marginLow, marginHigh),
    },
  };
}

function minMaxScale(
  rawValues: ReadonlyMap<string, number>,
  neutralSingle: (val: number) => number
): Map<string, number> {
  const result = new Map<string, number>();
  if (rawValues.size === 0) return result;

  const entries = Array.from(rawValues.entries());
  const vals = entries.map(([, v]) => v);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const { minRelative, maxRelative } = PLANNER_CONFIG.potentialIndex;

  if (Math.abs(maxVal - minVal) < 1e-9) {
    for (const [id, v] of entries) {
      result.set(id, neutralSingle(v));
    }
    return result;
  }

  const span = maxVal - minVal;
  const targetSpan = maxRelative - minRelative;
  for (const [id, v] of entries) {
    const scaled = minRelative + ((v - minVal) / span) * targetSpan;
    result.set(id, Number(scaled.toFixed(1)));
  }
  return result;
}

/**
 * Computes a RELATIVE 0-100 potential index across compared crops:
 * - From midpoint of per-acre profit range when profit is ready
 * - Else from market signal (momentum + range position vs trailing median)
 */
export function computeRelativePotentialIndices(
  items: ReadonlyArray<{
    cropId: string;
    profit: ProfitPotentialResult;
    market: MarketSignalResult;
  }>
): Map<
  string,
  {
    potentialIndex: number;
    potentialBasis: "relative_profit_per_acre" | "relative_market_signal" | "no_data";
  }
> {
  const profitMids = new Map<string, number>();
  const marketSignals = new Map<string, number>();

  for (const item of items) {
    if (item.profit.status === "ready") {
      const mid =
        (item.profit.perAcreRange.low + item.profit.perAcreRange.high) / 2;
      profitMids.set(item.cropId, mid);
    } else if (item.market.range !== null) {
      const midExpected = (item.market.range.low + item.market.range.high) / 2;
      const trailing = item.market.momentum.trailingMedian;
      const rangeVsMedianPct =
        trailing && trailing > 0 ? ((midExpected - trailing) / trailing) * 100 : 0;
      const momentumPct = item.market.momentum.pctDiff ?? 0;
      // Combine market range lift vs median with recent momentum
      marketSignals.set(item.cropId, rangeVsMedianPct * 0.6 + momentumPct * 0.4);
    }
  }

  const cfg = PLANNER_CONFIG.potentialIndex;
  const scaledProfit = minMaxScale(profitMids, (v) =>
    v > 0
      ? cfg.singleCropPositiveProfit
      : v === 0
        ? cfg.singleCropZeroProfit
        : cfg.singleCropNegativeProfit
  );
  const scaledMarket = minMaxScale(
    marketSignals,
    (v) => Math.max(cfg.minRelative, Math.min(cfg.maxRelative, cfg.marketBaselineNeutral + v))
  );

  const out = new Map<
    string,
    {
      potentialIndex: number;
      potentialBasis: "relative_profit_per_acre" | "relative_market_signal" | "no_data";
    }
  >();

  for (const item of items) {
    const profitScore = scaledProfit.get(item.cropId);
    if (profitScore !== undefined) {
      out.set(item.cropId, {
        potentialIndex: profitScore,
        potentialBasis: "relative_profit_per_acre",
      });
      continue;
    }

    const marketScore = scaledMarket.get(item.cropId);
    if (marketScore !== undefined) {
      out.set(item.cropId, {
        potentialIndex: marketScore,
        potentialBasis: "relative_market_signal",
      });
      continue;
    }

    out.set(item.cropId, {
      potentialIndex: 0,
      potentialBasis: "no_data",
    });
  }

  return out;
}
