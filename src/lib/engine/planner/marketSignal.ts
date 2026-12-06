import { getMspForCrop } from "@/lib/data/msp";
import { forecastSeries } from "@/lib/engine/forecast";
import { parseDateInIST } from "@/lib/season";
import type {
  ConfidenceLevel,
  MspRecord,
  PriceSeries,
  SeasonType,
} from "@/lib/types";
import { PLANNER_CONFIG } from "./planner.config";
import type {
  MarketSignalResult,
  MomentumSummary,
  MspReferenceSummary,
  NumericRange,
} from "./types";

interface ParsedValidPoint {
  date: string;
  year: number;
  month: number;
  modal: number;
}

export function quantile(sorted: ReadonlyArray<number>, q: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const clampedQ = Math.max(0, Math.min(1, q));
  const pos = clampedQ * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  const weight = pos - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * weight;
}

export function median(values: ReadonlyArray<number>): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return quantile(sorted, 0.5);
}

/**
 * Computes minimum whole calendar months from `todayIso` until the target
 * harvest window months begin.
 */
export function computeHorizonMonths(
  todayIso: string,
  harvestMonths: ReadonlyArray<number>
): number {
  if (harvestMonths.length === 0) return 0;
  const { month: currentMonth } = parseDateInIST(todayIso);
  let minDelta = 12;
  for (const hm of harvestMonths) {
    const delta = hm >= currentMonth ? hm - currentMonth : hm + 12 - currentMonth;
    if (delta < minDelta) minDelta = delta;
  }
  return minDelta;
}

function extractParsedValidPoints(
  series: PriceSeries | null
): ParsedValidPoint[] {
  if (!series) return [];
  const valid: ParsedValidPoint[] = [];
  for (const pt of series.points) {
    if (pt.modal === null || !Number.isFinite(pt.modal) || pt.modal <= 0) {
      continue;
    }
    const parts = pt.date.split("-");
    if (parts.length < 2) continue;
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    if (!Number.isFinite(year) || !Number.isFinite(month)) continue;
    valid.push({
      date: pt.date,
      year,
      month,
      modal: pt.modal,
    });
  }
  valid.sort((a, b) => a.date.localeCompare(b.date));
  return valid;
}

function buildMomentum(valid: ReadonlyArray<ParsedValidPoint>): MomentumSummary {
  if (valid.length === 0) {
    return {
      currentModal: null,
      trailingMedian: null,
      pctDiff: null,
      direction: "unavailable",
    };
  }

  const latest = valid[valid.length - 1];
  const currentModal = latest.modal;
  const trailingSlice = valid.slice(
    -PLANNER_CONFIG.marketSignal.trailingMedianDays
  );
  const trailingMedian = median(trailingSlice.map((p) => p.modal));

  if (!Number.isFinite(trailingMedian) || trailingMedian <= 0) {
    return {
      currentModal,
      trailingMedian: null,
      pctDiff: null,
      direction: "unavailable",
    };
  }

  const pctDiff = Number(
    (((currentModal - trailingMedian) / trailingMedian) * 100).toFixed(2)
  );
  const band = PLANNER_CONFIG.marketSignal.momentumNearBandPct;
  const direction =
    pctDiff >= band ? "above" : pctDiff <= -band ? "below" : "near";

  return {
    currentModal,
    trailingMedian: Math.round(trailingMedian),
    pctDiff,
    direction,
  };
}

function buildMspSummary(
  cropId: string,
  injectedMsp?: MspRecord | null
): MspReferenceSummary {
  const mspRec =
    injectedMsp !== undefined ? injectedMsp : getMspForCrop(cropId);
  if (!mspRec || mspRec.pricePerQuintal === null || mspRec.pricePerQuintal <= 0) {
    return {
      available: false,
      pricePerQuintal: null,
      season: mspRec?.season ?? null,
      label: "MSP not loaded",
      source: mspRec?.source ?? "Not loaded",
      note: "Price support reference",
    };
  }

  return {
    available: true,
    pricePerQuintal: mspRec.pricePerQuintal,
    season: mspRec.season,
    label: `₹${mspRec.pricePerQuintal.toLocaleString("en-IN")}/qtl (${mspRec.season})`,
    source: mspRec.source,
    note: "Price support reference",
  };
}

function capConfidence(
  base: ConfidenceLevel,
  priorSeasons: number,
  horizonMonths: number
): { confidence: ConfidenceLevel; horizonCapped: boolean } {
  const { minPriorSeasonsForNonLowConfidence, horizonCapMonths } =
    PLANNER_CONFIG.marketSignal;

  if (priorSeasons < minPriorSeasonsForNonLowConfidence) {
    return { confidence: "Low", horizonCapped: false };
  }

  if (horizonMonths > horizonCapMonths && base === "High") {
    return { confidence: "Medium", horizonCapped: true };
  }

  return { confidence: base, horizonCapped: false };
}

/**
 * Evaluates expected harvest price range, momentum, confidence caps, and MSP
 * support reference for a crop in the target planning season.
 */
export function computeMarketSignal(params: {
  cropId: string;
  planningSeason: SeasonType;
  todayIso: string;
  series: PriceSeries | null;
  mspRecord?: MspRecord | null;
}): MarketSignalResult {
  const { cropId, planningSeason, todayIso, series, mspRecord } = params;
  const cfg = PLANNER_CONFIG.marketSignal;
  const harvestMonths = cfg.harvestWindowMonthsBySeason[planningSeason];
  const horizonMonths = computeHorizonMonths(todayIso, harvestMonths);

  const valid = extractParsedValidPoints(series);
  const historyDays = valid.length;
  const historyLabel = `History: ${historyDays} days`;
  const momentum = buildMomentum(valid);
  const msp = buildMspSummary(cropId, mspRecord);

  const harvestSet = new Set(harvestMonths);
  const windowPoints = valid.filter((p) => harvestSet.has(p.month));
  const priorYearsSet = new Set(windowPoints.map((p) => p.year));
  const priorSeasons = priorYearsSet.size;

  // Path 1: Seasonal history (>= 2 prior harvest window years present)
  if (
    priorSeasons >= cfg.minPriorYearsForSeasonalHistory &&
    windowPoints.length >= 2
  ) {
    const sortedModals = windowPoints
      .map((p) => p.modal)
      .sort((a, b) => a - b);
    const low = Math.round(
      quantile(sortedModals, cfg.seasonalPercentiles.low)
    );
    const high = Math.max(
      low + 1,
      Math.round(quantile(sortedModals, cfg.seasonalPercentiles.high))
    );
    const range: NumericRange = { low, high };

    const rawBaseConfidence: ConfidenceLevel =
      priorSeasons >= cfg.minPriorSeasonsForNonLowConfidence &&
      historyDays >= cfg.minHistoryDaysForHighConfidence
        ? "High"
        : priorSeasons >= cfg.minPriorSeasonsForNonLowConfidence
          ? "Medium"
          : "Low";

    const { confidence, horizonCapped } = capConfidence(
      rawBaseConfidence,
      priorSeasons,
      horizonMonths
    );

    const reason =
      `P25-P75 across ${windowPoints.length} harvest-window records from ` +
      `${priorSeasons} prior seasons (${historyLabel}; horizon ${horizonMonths}m).`;

    return {
      range,
      method: "seasonal history",
      confidence,
      reason,
      historyDays,
      historyLabel,
      priorSeasons,
      horizonMonths,
      horizonCapped,
      momentum,
      msp,
    };
  }

  // Path 2: Fallback via forecast.ts widened to planning window (forced Low confidence)
  if (series && historyDays >= 2) {
    const baseForecast = forecastSeries(series, 7);
    const lastDay = baseForecast.days[baseForecast.days.length - 1];
    if (lastDay) {
      const mid = (lastDay.low + lastDay.high) / 2;
      const baseHalfWidth = Math.max(1, (lastDay.high - lastDay.low) / 2);
      const widenedHalf = Math.max(
        baseHalfWidth * cfg.fallbackHalfWidthMultiplier,
        mid * cfg.fallbackMinHalfWidthPct
      );
      const low = Math.max(1, Math.round(mid - widenedHalf));
      const high = Math.max(low + 1, Math.round(mid + widenedHalf));

      const reason =
        `Only ${priorSeasons} prior harvest season(s) found (${historyLabel}); ` +
        `widened short-term trend baseline around ₹${Math.round(mid).toLocaleString("en-IN")}/qtl.`;

      return {
        range: { low, high },
        method: "trend baseline, limited history",
        confidence: "Low",
        reason,
        historyDays,
        historyLabel,
        priorSeasons,
        horizonMonths,
        horizonCapped: horizonMonths > cfg.horizonCapMonths,
        momentum,
        msp,
      };
    }
  }

  // Path 3: Insufficient history
  return {
    range: null,
    method: "no_data",
    confidence: "Low",
    reason: `Insufficient mandi price history (${historyLabel}) to form an expected range.`,
    historyDays,
    historyLabel,
    priorSeasons,
    horizonMonths,
    horizonCapped: false,
    momentum,
    msp,
  };
}
