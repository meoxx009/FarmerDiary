import { getCropById, resolveCropId } from "@/lib/data/crops";
import { getDistrictCoordinates } from "@/lib/data/locations";
import { getMandis } from "@/lib/data/mandis";
import { getMspForCrop } from "@/lib/data/msp";
import { getHistory, getLatestPricesForCrop } from "@/lib/data/prices";
import { fetchOpenMeteoForecast } from "@/lib/open-meteo";
import {
  getCropsInSeason,
  getNextSeason,
  getSeasonLabel,
  getToday,
  SEASONS,
} from "@/lib/season";
import type { WeatherForecast } from "@/lib/types";
import { computeMarketSignal } from "./marketSignal";
import { ASSUMPTION_LABEL, PLANNER_CONFIG } from "./planner.config";
import { extractDiaryPrefills, getYieldReference } from "./prefill";
import {
  computeProfitPotential,
  computeRelativePotentialIndices,
  toAcres,
} from "./profit";
import {
  computeInputCostRisk,
  computeMarketAccessStorageRisk,
  computeOverallRisk,
  computePestDiseaseRisk,
  computePriceRisk,
  computeWeatherClimateRisk,
} from "./risk";
import type {
  InputValueSource,
  PlannerCropDataset,
  PlannerCropInput,
  PlannerCropResult,
  PlannerDataset,
  PlannerInput,
  PlannerOutput,
  PlannerRunOptions,
} from "./types";

export { ASSUMPTION_LABEL, PLANNER_CONFIG } from "./planner.config";
export { computeHorizonMonths, computeMarketSignal, median, quantile } from "./marketSignal";
export { extractDiaryPrefills, getYieldReference } from "./prefill";
export {
  computeProfitPotential,
  computeRelativePotentialIndices,
  toAcres,
} from "./profit";
export {
  computeInputCostRisk,
  computeMarketAccessStorageRisk,
  computeOverallRisk,
  computePestDiseaseRisk,
  computePriceRisk,
  computeWeatherClimateRisk,
  scoreToRiskBand,
} from "./risk";
export type {
  AreaUnit,
  DataBasisTag,
  DiaryCropPrefill,
  InputValueSource,
  MarketSignalMethod,
  MarketSignalResult,
  MomentumSummary,
  MspReferenceSummary,
  NumericRange,
  PlannerCropDataset,
  PlannerCropInput,
  PlannerCropResult,
  PlannerDataset,
  PlannerInput,
  PlannerOutput,
  PlannerRunOptions,
  ProfitPotentialMissing,
  ProfitPotentialReady,
  ProfitPotentialResult,
  RiskAssessmentResult,
  RiskBand,
  RiskCategoryId,
  RiskCategoryResult,
  RiskPreference,
  SeasonTimelineInfo,
  WaterAvailability,
  YieldReferenceEntry,
} from "./types";

function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const t1 = Date.parse(`${earlierIso}T00:00:00Z`);
  const t2 = Date.parse(`${laterIso}T00:00:00Z`);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return Infinity;
  return Math.round((t2 - t1) / 86_400_000);
}

/**
 * Pure, synchronous evaluation of a season plan given preloaded market/crop datasets.
 */
export function evaluateSeasonPlan(
  input: PlannerInput,
  dataset: PlannerDataset
): PlannerOutput {
  const today = input.today ?? getToday();
  const planningSeason = input.planningSeason ?? getNextSeason(today).id;
  const planningSeasonLabel = getSeasonLabel(planningSeason, today, "en");
  const seasonMeta =
    SEASONS.find((s) => s.id === planningSeason) ?? SEASONS[0];

  const areaAcres = toAcres(input.area, input.unit);
  const lambda = PLANNER_CONFIG.riskPreferenceLambda.values[input.riskPreference];
  const rankingFormula = `rankScore = potentialIndex * (1 - ${lambda} * (overallRisk / 100))`;

  const candidateInputs: ReadonlyArray<PlannerCropInput> =
    input.crops.length > 0
      ? input.crops
      : getCropsInSeason(planningSeason).map((cropId) => ({ cropId }));

  const staged = candidateInputs.map((rawItem) => {
    const cropId = resolveCropId(rawItem.cropId);
    const data: PlannerCropDataset | undefined = dataset.byCropId[cropId];
    const cropMeta = data?.crop ?? getCropById(cropId);

    // Resolve user vs diary vs official yield reference without ever inventing data
    const resolvedYield =
      typeof rawItem.expectedYieldPerAcre === "number" &&
      Number.isFinite(rawItem.expectedYieldPerAcre)
        ? rawItem.expectedYieldPerAcre
        : data?.diaryPrefill?.expectedYieldPerAcre ??
          data?.yieldReference?.yieldPerAcre ??
          null;

    const yieldSource: InputValueSource =
      typeof rawItem.expectedYieldPerAcre === "number" &&
      Number.isFinite(rawItem.expectedYieldPerAcre)
        ? rawItem.yieldSource ?? "user"
        : data?.diaryPrefill?.expectedYieldPerAcre !== undefined
          ? "diary"
          : data?.yieldReference
            ? "reference"
            : "user";

    const resolvedCost =
      typeof rawItem.costPerAcre === "number" &&
      Number.isFinite(rawItem.costPerAcre)
        ? rawItem.costPerAcre
        : data?.diaryPrefill?.costPerAcre ?? null;

    const costSource: InputValueSource =
      typeof rawItem.costPerAcre === "number" &&
      Number.isFinite(rawItem.costPerAcre)
        ? rawItem.costSource ?? "user"
        : data?.diaryPrefill?.costPerAcre !== undefined
          ? "diary"
          : "user";

    const market = computeMarketSignal({
      cropId,
      planningSeason,
      todayIso: today,
      series: data?.series ?? null,
      mspRecord: data?.msp,
    });

    const profit = computeProfitPotential({
      areaAcres,
      expectedYieldPerAcre: resolvedYield,
      costPerAcre: resolvedCost,
      yieldSource,
      costSource,
      marketRange: market.range,
    });

    const priceCat = computePriceRisk(data?.series ?? null);
    const weatherCat = computeWeatherClimateRisk(
      cropMeta,
      input.water,
      dataset.weatherForecast ?? null
    );
    const pestCat = computePestDiseaseRisk(cropMeta);
    const costCat = computeInputCostRisk({
      expectedYieldPerAcre: resolvedYield,
      costPerAcre: resolvedCost,
      marketRange: market.range,
    });
    const marketStorageCat = computeMarketAccessStorageRisk({
      crop: cropMeta,
      reportingMandisCount30d: data?.reportingMandisCount30d ?? null,
    });

    const risk = computeOverallRisk([
      priceCat,
      weatherCat,
      pestCat,
      costCat,
      marketStorageCat,
    ]);

    return {
      cropId,
      cropMeta,
      data,
      market,
      profit,
      risk,
    };
  });

  const potentialIndices = computeRelativePotentialIndices(
    staged.map((s) => ({
      cropId: s.cropId,
      profit: s.profit,
      market: s.market,
    }))
  );

  const globalAssumptions: ReadonlyArray<string> = [
    `Weights (price ${PLANNER_CONFIG.categoryWeights.weights.price}, weather ${PLANNER_CONFIG.categoryWeights.weights.weatherClimate}, pest ${PLANNER_CONFIG.categoryWeights.weights.pestDisease}, cost ${PLANNER_CONFIG.categoryWeights.weights.inputCost}, access/storage ${PLANNER_CONFIG.categoryWeights.weights.marketAccessStorage}): ${ASSUMPTION_LABEL}.`,
    `Risk bands (0-33 Low, 34-66 Medium, 67-100 High) and riskPreference lambda=${lambda}: ${ASSUMPTION_LABEL}.`,
    `Market horizon cap (> ${PLANNER_CONFIG.marketSignal.horizonCapMonths}m max Medium; < ${PLANNER_CONFIG.marketSignal.minPriorSeasonsForNonLowConfidence} prior seasons max Low): ${ASSUMPTION_LABEL}.`,
  ];

  const unsortedResults: PlannerCropResult[] = staged.map((item) => {
    const pot = potentialIndices.get(item.cropId) ?? {
      potentialIndex: 0,
      potentialBasis: "no_data" as const,
    };
    const riskUsed =
      item.risk.overall ?? PLANNER_CONFIG.neutralRiskWhenMissing.value;
    const rankScore = Number(
      (pot.potentialIndex * (1 - lambda * (riskUsed / 100))).toFixed(2)
    );

    const notes: string[] = [];
    notes.push(`${item.market.msp.note}: ${item.market.msp.label}`);
    if (item.data?.diaryPrefill) {
      notes.push(
        `Prefilled "${item.data.diaryPrefill.seasonName}" (${item.data.diaryPrefill.tag}).`
      );
    }
    if (item.profit.status === "needs_inputs") {
      notes.push(
        "Profit range not calculated: yield and cost per acre were not provided."
      );
    }
    if (item.risk.lowDataLabel) {
      notes.push(item.risk.lowDataLabel);
    }
    if (
      !item.cropMeta ||
      item.cropMeta.storable === null ||
      item.cropMeta.perishable === null
    ) {
      notes.push("Storability/perishability attributes are not verified.");
    }
    if (item.market.horizonCapped) {
      notes.push(
        `Confidence capped at Medium because harvest horizon (${item.market.horizonMonths}m) exceeds ${PLANNER_CONFIG.marketSignal.horizonCapMonths} months.`
      );
    }

    const cropAssumptions: string[] = [
      `Market method: ${item.market.method} (${item.market.historyLabel}; ${ASSUMPTION_LABEL}).`,
      `Timeline guidance (${seasonMeta.sowingNote} sowing / ${seasonMeta.harvestNote} harvest): General guidance, varies by state and crop.`,
    ];

    return {
      cropId: item.cropId,
      cropNameEn: item.cropMeta?.nameEn ?? item.cropId,
      cropNameHi: item.cropMeta?.nameHi ?? item.cropId,
      unit: item.cropMeta?.unit ?? null,
      verified: Boolean(item.cropMeta?.verified),
      storable: item.cropMeta?.storable ?? null,
      perishable: item.cropMeta?.perishable ?? null,
      waterNeed: item.cropMeta?.waterNeed ?? null,
      pestPressure: item.cropMeta?.pestPressure ?? null,
      rainDependence: item.cropMeta?.rainDependence ?? null,
      market: item.market,
      profit: item.profit,
      potentialIndex: pot.potentialIndex,
      potentialBasis: pot.potentialBasis,
      potentialLabel: "RELATIVE",
      risk: item.risk,
      rankScore,
      rank: 0,
      notes,
      assumptions: cropAssumptions,
      timeline: {
        sowing: seasonMeta.sowingNote,
        harvest: seasonMeta.harvestNote,
        tag: "General guidance",
      },
      ...(item.data?.series
        ? {
            priceHistoryPoints: item.data.series.points.map((pt) => ({
              date: pt.date,
              modal: pt.modal,
            })),
            priceSource: item.data.series.source,
            priceFetchedAt: item.data.series.fetchedAt,
            priceDemo: item.data.series.demo,
          }
        : {}),
    };
  });

  const sorted = [...unsortedResults].sort((a, b) => {
    if (Math.abs(b.rankScore - a.rankScore) > 1e-6) {
      return b.rankScore - a.rankScore;
    }
    if (Math.abs(b.potentialIndex - a.potentialIndex) > 1e-6) {
      return b.potentialIndex - a.potentialIndex;
    }
    return a.cropId.localeCompare(b.cropId);
  });

  const ranked = sorted.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  const anyDemo = staged.some((s) => s.data?.series?.demo !== false);

  return {
    today,
    planningSeason,
    planningSeasonLabel,
    areaAcres: Number(areaAcres.toFixed(4)),
    water: input.water,
    riskPreference: input.riskPreference,
    rankingFormula,
    crops: ranked,
    assumptions: globalAssumptions,
    demo: anyDemo,
  };
}

/**
 * Loads price histories, nearby reporting mandi counts, MSP references, and
 * optional Dexie diary prefills, then evaluates the season plan.
 */
export async function runSeasonPlanner(
  input: PlannerInput,
  options: PlannerRunOptions = {}
): Promise<PlannerOutput> {
  const today = input.today ?? getToday();
  const planningSeason = input.planningSeason ?? getNextSeason(today).id;
  const candidateInputs: ReadonlyArray<PlannerCropInput> =
    input.crops.length > 0
      ? input.crops
      : getCropsInSeason(planningSeason).map((cropId) => ({ cropId }));

  const cropIds = candidateInputs.map((c) => resolveCropId(c.cropId));
  const cacheKey = `farmerdiary-planner-cache:${options.mode ?? "auto"}:${planningSeason}:${input.district}:${cropIds.join(",")}`;
  const isOffline =
    typeof navigator !== "undefined" && navigator.onLine === false;

  if (isOffline && typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(cacheKey);
      if (raw) {
        const cached = JSON.parse(raw) as PlannerOutput;
        if (cached && Array.isArray(cached.crops)) {
          return { ...cached, fromCache: true };
        }
      }
    } catch {
      // ignore invalid cache
    }
  }

  const diaryPrefills = extractDiaryPrefills(
    options.diarySeasons ?? [],
    options.diaryExpenses ?? [],
    cropIds
  );

  const districtMandis = getMandis(input.state, input.district, "demo");
  const stateMandis = getMandis(input.state, undefined, "demo");
  const primaryMandiId =
    districtMandis[0]?.id ?? stateMandis[0]?.id ?? "bhopal";

  const districtMandiIds = new Set(districtMandis.map((m) => m.id.toLowerCase()));
  const stateMandiIds = new Set(stateMandis.map((m) => m.id.toLowerCase()));

  const entries = await Promise.all(
    cropIds.map(async (cropId): Promise<[string, PlannerCropDataset]> => {
      const [series, latestRecords] = await Promise.all([
        getHistory(
          cropId,
          primaryMandiId,
          PLANNER_CONFIG.marketSignal.historyMonthsToFetch,
          options.mode
        ),
        getLatestPricesForCrop(cropId, options.mode),
      ]);

      const recentRecords = latestRecords.filter((rec) => {
        const ageDays = daysBetweenIso(rec.date, today);
        return ageDays >= 0 && ageDays <= 30;
      });

      const districtHits = new Set<string>();
      const stateHits = new Set<string>();
      for (const rec of recentRecords) {
        const mId = rec.mandi.trim().toLowerCase();
        if (districtMandiIds.has(mId)) districtHits.add(mId);
        if (stateMandiIds.has(mId)) stateHits.add(mId);
      }

      const reportingMandisCount30d =
        districtMandiIds.size > 0 && districtHits.size > 0
          ? districtHits.size
          : stateMandiIds.size > 0
            ? stateHits.size
            : latestRecords.length > 0
              ? recentRecords.length
              : null;

      return [
        cropId,
        {
          crop: getCropById(cropId),
          series,
          msp: getMspForCrop(cropId),
          reportingMandisCount30d,
          diaryPrefill: diaryPrefills.get(cropId) ?? null,
          yieldReference: getYieldReference(cropId, input.state, input.district),
        },
      ];
    })
  );

  const byCropId = Object.fromEntries(entries);

  const targetCoords =
    options.coords ??
    getDistrictCoordinates(input.state || "mp", input.district || "bhopal");
  const weatherForecast: WeatherForecast | null =
    options.weatherForecast ??
    (await fetchOpenMeteoForecast(targetCoords.lat, targetCoords.lon));

  const output = evaluateSeasonPlan(
    {
      ...input,
      today,
      planningSeason,
      crops: candidateInputs,
    },
    { byCropId, weatherForecast }
  );

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(cacheKey, JSON.stringify(output));
    } catch {
      // ignore storage quota errors
    }
  }

  return { ...output, fromCache: isOffline };
}
