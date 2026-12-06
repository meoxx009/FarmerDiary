import type {
  RiskCategoryId,
  RiskPreference,
  WaterAvailability,
} from "./types";
import type { CropWaterNeed, SeasonType } from "@/lib/types";

/**
 * Every threshold and weight in this file carries this explicit disclosure
 * per FarmerDiary Rule 17 until calibrated against historical backtests.
 */
export const ASSUMPTION_LABEL = "our assumption, to be tuned by backtest" as const;

export const PLANNER_CONFIG = {
  /** Exact SI conversion factor from hectares to acres. */
  hectareToAcre: {
    value: 2.47105381,
    assumption: "standard unit conversion",
  },

  /** Risk score thresholds (0-100, higher = riskier). */
  riskBands: {
    lowMax: 33,
    mediumMax: 66,
    assumption: ASSUMPTION_LABEL,
  },

  /** Base weights across the 5 risk categories (must sum to 1.0). */
  categoryWeights: {
    weights: {
      price: 0.30,
      weatherClimate: 0.25,
      pestDisease: 0.15,
      inputCost: 0.15,
      marketAccessStorage: 0.15,
    } satisfies Record<RiskCategoryId, number>,
    assumption: ASSUMPTION_LABEL,
  },

  /** Coverage below 50% marks the overall score indicative only. */
  lowCoverageThreshold: {
    value: 0.50,
    assumption: ASSUMPTION_LABEL,
  },

  /** Risk aversion multipliers used ONLY for ranking order. */
  riskPreferenceLambda: {
    values: {
      low: 0.8,
      balanced: 0.5,
      high: 0.2,
    } satisfies Record<RiskPreference, number>,
    assumption: ASSUMPTION_LABEL,
  },

  /** Neutral fallback overall risk (0-100) only for rankScore when overall risk is null. */
  neutralRiskWhenMissing: {
    value: 50,
    assumption: ASSUMPTION_LABEL,
  },

  /** Market signal horizon, confidence caps, and fallback dispersion parameters. */
  marketSignal: {
    minPriorYearsForSeasonalHistory: 2,
    minPriorSeasonsForNonLowConfidence: 3,
    minHistoryDaysForHighConfidence: 180,
    horizonCapMonths: 3,
    seasonalPercentiles: {
      low: 0.25,
      high: 0.75,
    },
    fallbackHalfWidthMultiplier: 1.75,
    fallbackMinHalfWidthPct: 0.15,
    historyMonthsToFetch: 36,
    trailingMedianDays: 180,
    momentumNearBandPct: 2,
    harvestWindowMonthsBySeason: {
      kharif: [9, 10],
      rabi: [3, 4],
      zaid: [5, 6],
    } satisfies Record<SeasonType, ReadonlyArray<number>>,
    assumption: ASSUMPTION_LABEL,
  },

  /** Price risk mapping from monthly modal CV and >=10% drop frequency. */
  priceRisk: {
    minMonthsForScore: 2,
    minMonthsForConfidentScore: 12,
    cvLow: 0.05,
    cvHigh: 0.35,
    largeDropPct: 0.10,
    dropFreqHigh: 0.35,
    cvWeight: 0.65,
    dropFreqWeight: 0.35,
    assumption: ASSUMPTION_LABEL,
  },

  /** Weather & climate risk matrix combining crop waterNeed and user water availability. */
  weatherRisk: {
    matrix: {
      low: { irrigated: 20, mixed: 25, rainfed: 35 },
      medium: { irrigated: 25, mixed: 45, rainfed: 65 },
      high: { irrigated: 35, mixed: 65, rainfed: 88 },
    } satisfies Record<CropWaterNeed, Record<WaterAvailability, number>>,
    rainDependenceAdjustment: {
      low: -5,
      medium: 0,
      high: 8,
    },
    waterExposureMultiplier: {
      irrigated: 0,
      mixed: 0.5,
      rainfed: 1,
    } satisfies Record<WaterAvailability, number>,
    assumption: ASSUMPTION_LABEL,
  },

  /** Pest & disease risk score levels mapped from crop attribute only. */
  pestRisk: {
    levels: {
      low: 22,
      medium: 52,
      high: 80,
    },
    assumption: ASSUMPTION_LABEL,
  },

  /** Input cost risk mapped from user cost-per-acre to expected revenue midpoint ratio. */
  inputCostRisk: {
    lowRatio: 0.30,
    highRatio: 1.00,
    minScore: 10,
    maxScore: 95,
    assumption: ASSUMPTION_LABEL,
  },

  /** Market access & storage risk thresholds from reporting mandis + storability/perishability. */
  marketAccessStorageRisk: {
    mandiCountScores: [
      { minCount: 5, score: 18 },
      { minCount: 3, score: 30 },
      { minCount: 2, score: 45 },
      { minCount: 1, score: 60 },
      { minCount: 0, score: 85 },
    ] as ReadonlyArray<{ minCount: number; score: number }>,
    unknownMandiBaseScore: 50,
    storableAdjustment: -10,
    perishablePenalty: 25,
    unknownStorabilityPenalty: 18,
    assumption: ASSUMPTION_LABEL,
  },

  /** Relative potential index normalisation bounds across compared crops (0-100). */
  potentialIndex: {
    minRelative: 20,
    maxRelative: 95,
    singleCropPositiveProfit: 60,
    singleCropZeroProfit: 40,
    singleCropNegativeProfit: 25,
    marketBaselineNeutral: 50,
    assumption: ASSUMPTION_LABEL,
  },
} as const;
