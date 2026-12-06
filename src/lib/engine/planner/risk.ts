import type { Crop, PriceSeries, WeatherForecast } from "@/lib/types";
import { PLANNER_CONFIG } from "./planner.config";
import type {
  DataBasisTag,
  NumericRange,
  RiskAssessmentResult,
  RiskBand,
  RiskCategoryId,
  RiskCategoryResult,
  WaterAvailability,
} from "./types";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function clamp01(val: number): number {
  return clamp(val, 0, 1);
}

export function scoreToRiskBand(score: number): RiskBand {
  if (score <= PLANNER_CONFIG.riskBands.lowMax) return "Low";
  if (score <= PLANNER_CONFIG.riskBands.mediumMax) return "Medium";
  return "High";
}

function computeMonthlyMeans(series: PriceSeries | null): number[] {
  if (!series) return [];
  const buckets = new Map<string, { sum: number; count: number }>();

  for (const pt of series.points) {
    if (pt.modal === null || !Number.isFinite(pt.modal) || pt.modal <= 0) {
      continue;
    }
    const ym = pt.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const prev = buckets.get(ym);
    if (prev) {
      prev.sum += pt.modal;
      prev.count += 1;
    } else {
      buckets.set(ym, { sum: pt.modal, count: 1 });
    }
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => v.sum / v.count);
}

function extractValidDailyPrices(series: PriceSeries | null): number[] {
  if (!series) return [];
  const byDate = new Map<string, number>();
  for (const pt of series.points) {
    if (pt.modal === null || !Number.isFinite(pt.modal) || pt.modal <= 0) {
      continue;
    }
    byDate.set(pt.date, pt.modal);
  }
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, val]) => val);
}

/**
 * Category 1: Price risk (weight 0.30)
 * Computed from monthly modal CV & drops, or daily volatility when 14+ real days exist.
 */
export function computePriceRisk(series: PriceSeries | null): RiskCategoryResult {
  const configuredWeight = PLANNER_CONFIG.categoryWeights.weights.price;
  const cfg = PLANNER_CONFIG.priceRisk;
  const monthlyMeans = computeMonthlyMeans(series);

  if (series && !series.demo) {
    const dailyPrices = extractValidDailyPrices(series);
    if (dailyPrices.length < 14) {
      return {
        id: "price",
        score: null,
        band: null,
        configuredWeight,
        effectiveWeight: 0,
        lowConfidence: true,
        reason: `Only ${dailyPrices.length} day(s) of mandi prices available (needs 14+ days).`,
        basis: "Not enough data",
        inputsUsed: [],
      };
    }

    const useMonthly = monthlyMeans.length >= cfg.minMonthsForScore;
    const values = useMonthly ? monthlyMeans : dailyPrices;
    const n = values.length;
    const mean = values.reduce((s, v) => s + v, 0) / n;
    const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
    const stdDev = Math.sqrt(variance);
    const cv = mean > 0 ? stdDev / mean : 0;

    let dropCount = 0;
    for (let i = 1; i < values.length; i += 1) {
      const prev = values[i - 1];
      const curr = values[i];
      if (prev > 0 && (prev - curr) / prev >= cfg.largeDropPct) {
        dropCount += 1;
      }
    }
    const transitions = values.length - 1;
    const dropFreq = transitions > 0 ? dropCount / transitions : 0;

    const cvNorm = clamp01((cv - cfg.cvLow) / (cfg.cvHigh - cfg.cvLow));
    const dropNorm = clamp01(dropFreq / cfg.dropFreqHigh);
    const rawScore = (cvNorm * cfg.cvWeight + dropNorm * cfg.dropFreqWeight) * 100;
    const score = Math.round(clamp(rawScore, 0, 100));
    const lowConfidence = !useMonthly || monthlyMeans.length < cfg.minMonthsForConfidentScore;

    return {
      id: "price",
      score,
      band: scoreToRiskBand(score),
      configuredWeight,
      effectiveWeight: configuredWeight,
      lowConfidence,
      reason: useMonthly
        ? `Monthly modal CV ${(cv * 100).toFixed(1)}% with ${dropCount}/${transitions} drop(s) >= 10% across ${n} months.`
        : `Daily modal CV ${(cv * 100).toFixed(1)}% with ${dropCount}/${transitions} day drop(s) >= 10% across ${dailyPrices.length} days.`,
      basis: "Our calculation from price history",
      inputsUsed: useMonthly
        ? ["monthlyModalPrices", `months:${n}`, `days:${dailyPrices.length}`]
        : ["dailyModalPrices", `days:${dailyPrices.length}`],
    };
  }

  if (monthlyMeans.length < cfg.minMonthsForScore) {
    return {
      id: "price",
      score: null,
      band: null,
      configuredWeight,
      effectiveWeight: 0,
      lowConfidence: true,
      reason: `Only ${monthlyMeans.length} month(s) of modal prices available.`,
      basis: "Not enough data",
      inputsUsed: [],
    };
  }

  const n = monthlyMeans.length;
  const mean = monthlyMeans.reduce((s, v) => s + v, 0) / n;
  const variance =
    monthlyMeans.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const cv = mean > 0 ? stdDev / mean : 0;

  let dropCount = 0;
  for (let i = 1; i < monthlyMeans.length; i += 1) {
    const prev = monthlyMeans[i - 1];
    const curr = monthlyMeans[i];
    if (prev > 0 && (prev - curr) / prev >= cfg.largeDropPct) {
      dropCount += 1;
    }
  }
  const transitions = monthlyMeans.length - 1;
  const dropFreq = transitions > 0 ? dropCount / transitions : 0;

  const cvNorm = clamp01((cv - cfg.cvLow) / (cfg.cvHigh - cfg.cvLow));
  const dropNorm = clamp01(dropFreq / cfg.dropFreqHigh);
  const rawScore = (cvNorm * cfg.cvWeight + dropNorm * cfg.dropFreqWeight) * 100;
  const score = Math.round(clamp(rawScore, 0, 100));
  const lowConfidence = n < cfg.minMonthsForConfidentScore;

  return {
    id: "price",
    score,
    band: scoreToRiskBand(score),
    configuredWeight,
    effectiveWeight: configuredWeight,
    lowConfidence,
    reason: `Monthly modal CV ${(cv * 100).toFixed(1)}% with ${dropCount}/${transitions} drop(s) >= 10% across ${n} months.`,
    basis: "Our calculation from price history",
    inputsUsed: ["monthlyModalPrices", `months:${n}`],
  };
}

/**
 * Category 2: Weather & climate risk (weight 0.25)
 * Uses crop waterNeed (+ optional rainDependence), user's water availability,
 * and Open-Meteo 7-day forecast when available.
 */
export function computeWeatherClimateRisk(
  crop: Crop | null,
  water: WaterAvailability,
  weatherForecast: WeatherForecast | null = null
): RiskCategoryResult {
  const configuredWeight =
    PLANNER_CONFIG.categoryWeights.weights.weatherClimate;

  if (!crop || crop.waterNeed === null) {
    return {
      id: "weatherClimate",
      score: null,
      band: null,
      configuredWeight,
      effectiveWeight: 0,
      lowConfidence: true,
      reason: "Crop water requirement attribute is not verified/available.",
      basis: "Not enough data",
      inputsUsed: [`water:${water}`],
    };
  }

  const cfg = PLANNER_CONFIG.weatherRisk;
  const base = cfg.matrix[crop.waterNeed][water];
  const rainDep = crop.rainDependence ?? null;
  const adj =
    rainDep !== null
      ? cfg.rainDependenceAdjustment[rainDep] * cfg.waterExposureMultiplier[water]
      : 0;
  const hasRealWeather =
    weatherForecast !== null &&
    !weatherForecast.demo &&
    weatherForecast.days.length > 0;

  let weatherAdj = 0;
  let weatherNote = "";
  if (hasRealWeather && weatherForecast) {
    const rainDays = weatherForecast.days.filter(
      (d) => d.riskFlag === "rain" || d.rainMm >= 8 || d.rainProbPct >= 55
    ).length;
    const heatDays = weatherForecast.days.filter(
      (d) => d.riskFlag === "heat" || d.tempMaxC >= 38
    ).length;
    const windDays = weatherForecast.days.filter(
      (d) => d.riskFlag === "wind" || d.windKmh >= 22
    ).length;

    const totalAlertDays = rainDays + heatDays + windDays;
    if (totalAlertDays > 0) {
      weatherAdj = Math.min(18, heatDays * 5 + rainDays * 4 + windDays * 3);
      weatherNote = ` Open-Meteo 7d alerts: ${rainDays} rain, ${heatDays} heat, ${windDays} wind day(s).`;
    } else if (water === "rainfed") {
      // Clear dry spell can strain rainfed crops needing medium/high water
      weatherAdj = crop.waterNeed === "high" ? 6 : 0;
      weatherNote = " Open-Meteo 7d forecast shows no heavy rain ahead.";
    } else {
      weatherAdj = -4;
      weatherNote = " Open-Meteo 7d forecast looks steady.";
    }
  }

  const score = Math.round(clamp(base + adj + weatherAdj, 0, 100));
  const basis: DataBasisTag = hasRealWeather
    ? "Our calculation from weather forecast"
    : crop.verified
      ? "Verified crop catalogue"
      : "General guidance (not verified)";

  return {
    id: "weatherClimate",
    score,
    band: scoreToRiskBand(score),
    configuredWeight,
    effectiveWeight: configuredWeight,
    lowConfidence: !crop.verified,
    reason: `Crop water need "${crop.waterNeed}" paired with "${water}" irrigation setting.${weatherNote}`,
    basis,
    inputsUsed: [
      `waterNeed:${crop.waterNeed}`,
      `water:${water}`,
      ...(rainDep ? [`rainDependence:${rainDep}`] : []),
      ...(hasRealWeather ? ["openMeteoForecast"] : []),
    ],
  };
}

/**
 * Category 3: Pest & disease risk (weight 0.15)
 * Maps qualitative catalogue pressure level only; never quotes loss percentages.
 */
export function computePestDiseaseRisk(crop: Crop | null): RiskCategoryResult {
  const configuredWeight = PLANNER_CONFIG.categoryWeights.weights.pestDisease;
  const pressure = crop?.pestPressure ?? null;

  if (!crop || pressure === null) {
    return {
      id: "pestDisease",
      score: null,
      band: null,
      configuredWeight,
      effectiveWeight: 0,
      lowConfidence: true,
      reason: "Pest and disease pressure attribute is not verified/available.",
      basis: "Not enough data",
      inputsUsed: [],
    };
  }

  const score = PLANNER_CONFIG.pestRisk.levels[pressure];
  const basis: DataBasisTag = crop.verified
    ? "Verified crop catalogue"
    : "General guidance (not verified)";

  return {
    id: "pestDisease",
    score,
    band: scoreToRiskBand(score),
    configuredWeight,
    effectiveWeight: configuredWeight,
    lowConfidence: !crop.verified,
    reason: `Qualitative pest/disease pressure level is "${pressure}" (no numeric loss % assumed).`,
    basis,
    inputsUsed: [`pestPressure:${pressure}`],
  };
}

/**
 * Category 4: Input cost risk (weight 0.15)
 * Cost-per-acre to expected revenue midpoint ratio from user/diary inputs.
 */
export function computeInputCostRisk(params: {
  expectedYieldPerAcre: number | null | undefined;
  costPerAcre: number | null | undefined;
  marketRange: NumericRange | null;
}): RiskCategoryResult {
  const configuredWeight = PLANNER_CONFIG.categoryWeights.weights.inputCost;
  const { expectedYieldPerAcre, costPerAcre, marketRange } = params;

  const validYield =
    typeof expectedYieldPerAcre === "number" &&
    Number.isFinite(expectedYieldPerAcre) &&
    expectedYieldPerAcre > 0;
  const validCost =
    typeof costPerAcre === "number" &&
    Number.isFinite(costPerAcre) &&
    costPerAcre >= 0;

  if (
    !validYield ||
    !validCost ||
    !marketRange ||
    !Number.isFinite(marketRange.low) ||
    !Number.isFinite(marketRange.high)
  ) {
    return {
      id: "inputCost",
      score: null,
      band: null,
      configuredWeight,
      effectiveWeight: 0,
      lowConfidence: true,
      reason: "Enter both expected yield and cost per acre to score input cost risk.",
      basis: "Not enough data",
      inputsUsed: [],
    };
  }

  const midPrice = (marketRange.low + marketRange.high) / 2;
  const expectedRevenueMid = expectedYieldPerAcre * midPrice;

  if (!Number.isFinite(expectedRevenueMid) || expectedRevenueMid <= 0) {
    return {
      id: "inputCost",
      score: null,
      band: null,
      configuredWeight,
      effectiveWeight: 0,
      lowConfidence: true,
      reason: "Expected revenue midpoint is unavailable to score cost ratio.",
      basis: "Not enough data",
      inputsUsed: [],
    };
  }

  const cfg = PLANNER_CONFIG.inputCostRisk;
  const ratio = costPerAcre / expectedRevenueMid;
  const ratioNorm = clamp01(
    (ratio - cfg.lowRatio) / (cfg.highRatio - cfg.lowRatio)
  );
  const score = Math.round(
    clamp(
      cfg.minScore + ratioNorm * (cfg.maxScore - cfg.minScore),
      cfg.minScore,
      cfg.maxScore
    )
  );

  return {
    id: "inputCost",
    score,
    band: scoreToRiskBand(score),
    configuredWeight,
    effectiveWeight: configuredWeight,
    lowConfidence: false,
    reason: `Cost per acre is ${(ratio * 100).toFixed(0)}% of expected mid revenue.`,
    basis: "From your inputs",
    inputsUsed: ["expectedYieldPerAcre", "costPerAcre", "marketRangeMid"],
  };
}

/**
 * Category 5: Market access & storage risk (weight 0.15)
 * Uses count of mandis reporting this crop in the user's district/state plus
 * crop storable/perishable flags (unknown flags raise risk and drop confidence).
 */
export function computeMarketAccessStorageRisk(params: {
  crop: Crop | null;
  reportingMandisCount30d: number | null;
}): RiskCategoryResult {
  const configuredWeight =
    PLANNER_CONFIG.categoryWeights.weights.marketAccessStorage;
  const { crop, reportingMandisCount30d } = params;
  const cfg = PLANNER_CONFIG.marketAccessStorageRisk;

  const hasMandiCount =
    typeof reportingMandisCount30d === "number" &&
    Number.isFinite(reportingMandisCount30d) &&
    reportingMandisCount30d >= 0;
  const hasKnownStorability =
    crop !== null && crop.storable !== null && crop.perishable !== null;

  if (!hasMandiCount && (!crop || (crop.storable === null && crop.perishable === null))) {
    return {
      id: "marketAccessStorage",
      score: null,
      band: null,
      configuredWeight,
      effectiveWeight: 0,
      lowConfidence: true,
      reason: "No mandi coverage count or verified storability attributes available.",
      basis: "Not enough data",
      inputsUsed: [],
    };
  }

  let baseScore: number = cfg.unknownMandiBaseScore;
  if (hasMandiCount) {
    const matched = cfg.mandiCountScores.find(
      (tier) => reportingMandisCount30d >= tier.minCount
    );
    baseScore = matched?.score ?? cfg.unknownMandiBaseScore;
  }

  let storageAdj = 0;
  let storageNote = "storability unknown (raises risk)";
  if (crop?.perishable === true) {
    storageAdj = cfg.perishablePenalty;
    storageNote = "perishable crop";
  } else if (crop?.storable === true) {
    storageAdj = cfg.storableAdjustment;
    storageNote = "storable crop";
  }

  if (!hasKnownStorability) {
    storageAdj += cfg.unknownStorabilityPenalty;
  }

  const score = Math.round(clamp(baseScore + storageAdj, 0, 100));
  const verifiedAndComplete =
    hasMandiCount && Boolean(crop?.verified) && hasKnownStorability;
  const lowConfidence = !verifiedAndComplete;
  const basis: DataBasisTag = verifiedAndComplete
    ? "Our calculation from price history"
    : "General guidance (not verified)";

  const inputsUsed: string[] = [];
  if (hasMandiCount) inputsUsed.push(`reportingMandis:${reportingMandisCount30d}`);
  if (crop) {
    inputsUsed.push(
      `storable:${crop.storable === null ? "unknown" : String(crop.storable)}`,
      `perishable:${crop.perishable === null ? "unknown" : String(crop.perishable)}`
    );
  }

  return {
    id: "marketAccessStorage",
    score,
    band: scoreToRiskBand(score),
    configuredWeight,
    effectiveWeight: configuredWeight,
    lowConfidence,
    reason:
      (hasMandiCount
        ? `${reportingMandisCount30d} reporting mandi(s) in area; `
        : "Mandi count unavailable; ") + storageNote + ".",
    basis,
    inputsUsed,
  };
}

/**
 * Excludes categories whose score is null, re-normalises weights across
 * available categories, and flags overall scores with < 50% weight coverage.
 */
export function computeOverallRisk(
  categories: ReadonlyArray<RiskCategoryResult>
): RiskAssessmentResult {
  const allWeights = PLANNER_CONFIG.categoryWeights.weights;
  const totalConfiguredWeight = (
    Object.keys(allWeights) as ReadonlyArray<RiskCategoryId>
  ).reduce((sum, key) => sum + allWeights[key], 0);

  let availableWeight = 0;
  for (const cat of categories) {
    if (cat.score !== null) {
      availableWeight += cat.configuredWeight;
    }
  }

  const coverage =
    totalConfiguredWeight > 0 ? availableWeight / totalConfiguredWeight : 0;
  const coveragePct = Number((coverage * 100).toFixed(1));
  const lowDataLabel =
    coverage < PLANNER_CONFIG.lowCoverageThreshold.value
      ? "Low data: indicative only"
      : null;

  if (availableWeight <= 0) {
    return {
      overall: null,
      band: null,
      coverage: 0,
      coveragePct: 0,
      lowDataLabel: "Low data: indicative only",
      categories: categories.map((c) => ({ ...c, effectiveWeight: 0 })),
    };
  }

  let weightedSum = 0;
  const normalisedCategories: RiskCategoryResult[] = categories.map((cat) => {
    if (cat.score === null) {
      return { ...cat, effectiveWeight: 0 };
    }
    const effectiveWeight = cat.configuredWeight / availableWeight;
    weightedSum += cat.score * effectiveWeight;
    return {
      ...cat,
      effectiveWeight: Number(effectiveWeight.toFixed(4)),
    };
  });

  const overall = Math.round(clamp(weightedSum, 0, 100));

  return {
    overall,
    band: scoreToRiskBand(overall),
    coverage: Number(coverage.toFixed(4)),
    coveragePct,
    lowDataLabel,
    categories: normalisedCategories,
  };
}
