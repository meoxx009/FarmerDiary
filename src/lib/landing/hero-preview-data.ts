import type {
  DecisionOptionView,
  HomeDashboardData,
} from "@/hooks/use-home-dashboard";
import {
  getCropById,
  getDistrictCoordinates,
  getForecast,
  getHistory,
  getLatestPrice,
  getLatestPricesForCrop,
  getMandisInDistrict,
  listWarehouses,
} from "@/lib/data";
import {
  breakdown,
  evaluateDecision,
  forecastSeries,
  netPerQuintal,
  runSeasonPlanner,
  type PlannerOutput,
} from "@/lib/engine";
import { getToday } from "@/lib/season";
import type { DecisionOutcome, Warehouse, WeatherDay } from "@/lib/types";

export interface HeroProfitComparison {
  cityALabelEn: string;
  cityALabelHi: string;
  cityANetPerQtl: number;
  cityATotalNet: number;
  cityBLabelEn: string;
  cityBLabelHi: string;
  cityBNetPerQtl: number;
  cityBTotalNet: number;
  diffTotal: number;
  cityAGross: number;
  cityATotalCharges: number;
}

export interface HeroPreviewData {
  dashboard: HomeDashboardData;
  profitCompare: HeroProfitComparison;
  sparklineDelta: number;
  weatherDays: ReadonlyArray<WeatherDay>;
  weatherFetchedAt: string;
  weatherSource: string;
  warehouseSample: Warehouse | null;
  plannerOutput: PlannerOutput;
  sampleCrops: ReadonlyArray<{ id: string; nameEn: string; nameHi: string }>;
}

function ensureRange(
  low: number,
  high: number,
  fallbackPad = 45
): { low: number; high: number } {
  const safeLow = Math.max(0, Math.round(Math.min(low, high)));
  const safeHigh = Math.max(0, Math.round(Math.max(low, high)));
  if (safeHigh <= safeLow) {
    return {
      low: Math.max(0, safeLow - fallbackPad),
      high: safeHigh + fallbackPad,
    };
  }
  return { low: safeLow, high: safeHigh };
}

/**
 * Computes deterministic preview data for the landing page purely from the mock data layer
 * and calculation/planner engines. Zero invented statistics or hardcoded prices.
 */
export async function buildHeroPreviewData(): Promise<HeroPreviewData> {
  const crop = getCropById("wheat");
  if (!crop) {
    throw new Error("Wheat crop missing from curated catalogue");
  }

  const primaryMandi = getMandisInDistrict("bhopal")[0];
  const secondaryMandi = getMandisInDistrict("indore")[0];
  const mandiId = primaryMandi?.id ?? "bhopal";
  const otherMandiId = secondaryMandi?.id ?? "indore";
  const coords = getDistrictCoordinates("mp", "bhopal");

  const [
    latestBhopal,
    latestIndore,
    allCropPrices,
    history6m,
    warehouses,
    weather,
    plannerOutput,
  ] = await Promise.all([
    getLatestPrice(crop.id, mandiId, "demo"),
    getLatestPrice(crop.id, otherMandiId, "demo"),
    getLatestPricesForCrop(crop.id, "demo"),
    getHistory(crop.id, mandiId, 6, "demo"),
    listWarehouses({ state: "mp" }, "demo"),
    getForecast(coords.lat, coords.lon, "demo"),
    runSeasonPlanner(
      {
        today: getToday({ search: "" }),
        planningSeason: "rabi",
        state: "mp",
        district: "bhopal",
        area: 2,
        unit: "acre",
        water: "irrigated",
        riskPreference: "balanced",
        crops: [
          { cropId: "wheat" },
          { cropId: "gram" },
          { cropId: "mustard" },
        ],
      },
      { mode: "demo" }
    ),
  ]);

  if (!latestBhopal || !history6m) {
    throw new Error("Demo wheat dataset unavailable for hero preview");
  }

  const currentNet = Math.round(
    netPerQuintal({
      price: latestBhopal.modal,
      commissionPct: 0.02,
      mandiFeePct: 0.01,
      shrinkagePct: 0.01,
      transportPerQtl: 0,
      loadingPerQtl: 20,
    })
  );
  const currentLow = Math.round(
    netPerQuintal({
      price: latestBhopal.min,
      commissionPct: 0.02,
      mandiFeePct: 0.01,
      shrinkagePct: 0.01,
      transportPerQtl: 0,
      loadingPerQtl: 20,
    })
  );
  const currentHigh = Math.round(
    netPerQuintal({
      price: latestBhopal.max,
      commissionPct: 0.02,
      mandiFeePct: 0.01,
      shrinkagePct: 0.01,
      transportPerQtl: 0,
      loadingPerQtl: 20,
    })
  );

  const otherMandisWithBounds = allCropPrices
    .filter((r) => r.mandi !== latestBhopal.mandi)
    .map((r) => ({
      name: r.mandi,
      netPerQuintal: Math.round(
        netPerQuintal({
          price: r.modal,
          commissionPct: 0.02,
          mandiFeePct: 0.01,
          shrinkagePct: 0.01,
          transportPerQtl: 80,
          loadingPerQtl: 20,
        })
      ),
      netLow: Math.round(
        netPerQuintal({
          price: r.min,
          commissionPct: 0.02,
          mandiFeePct: 0.01,
          shrinkagePct: 0.01,
          transportPerQtl: 80,
          loadingPerQtl: 20,
        })
      ),
      netHigh: Math.round(
        netPerQuintal({
          price: r.max,
          commissionPct: 0.02,
          mandiFeePct: 0.01,
          shrinkagePct: 0.01,
          transportPerQtl: 80,
          loadingPerQtl: 20,
        })
      ),
    }))
    .sort((a, b) => b.netPerQuintal - a.netPerQuintal);

  const bestOther = otherMandisWithBounds[0] ?? null;
  const matchingWarehouse =
    warehouses.find((w) => w.type === "dry") ?? warehouses[0] ?? null;
  const storageCostPerQtl = matchingWarehouse
    ? Math.round(matchingWarehouse.pricePerMonth / 10)
    : 15;

  const annualInterestRate = 0.07;
  const interestCostPerQtl = Number(
    (currentNet * annualInterestRate * (1 / 12)).toFixed(1)
  );

  const forecast30 = forecastSeries(history6m, 30);
  const day30 = forecast30.days[forecast30.days.length - 1];
  const storageForecastSummary = day30
    ? {
        low: day30.low,
        mid: Math.round((day30.low + day30.high) / 2),
        high: day30.high,
        confidence: forecast30.confidence,
        reason: forecast30.reason,
      }
    : null;

  const decision = evaluateDecision({
    crop: {
      id: crop.id,
      storable: crop.storable,
      perishable: crop.perishable,
    },
    quantity: 10,
    currentMandi: {
      name: primaryMandi?.nameEn ?? "Bhopal",
      netPerQuintal: currentNet,
    },
    otherMandis: otherMandisWithBounds.map((m) => ({
      name: m.name,
      netPerQuintal: m.netPerQuintal,
    })),
    forecastAfterStorage: storageForecastSummary,
    storageCostPerQtl,
    storageMonths: 1,
    annualInterestRate,
  });

  const sellNowRange = ensureRange(currentLow, currentHigh);
  const sellOtherRange = bestOther
    ? ensureRange(bestOther.netLow, bestOther.netHigh)
    : sellNowRange;
  const storeRange = day30
    ? ensureRange(
        day30.low - storageCostPerQtl - interestCostPerQtl,
        day30.high - storageCostPerQtl - interestCostPerQtl
      )
    : sellNowRange;

  const optionViews: Record<DecisionOutcome, DecisionOptionView> = {
    SELL_NOW: {
      outcome: "SELL_NOW",
      rangeLow: sellNowRange.low,
      rangeHigh: sellNowRange.high,
      confidence:
        decision.outcome === "SELL_NOW" ? decision.confidence : "Medium",
    },
    STORE: {
      outcome: "STORE",
      rangeLow: storeRange.low,
      rangeHigh: storeRange.high,
      confidence:
        decision.outcome === "STORE"
          ? decision.confidence
          : forecast30.confidence,
    },
    SELL_AT_OTHER_MANDI: {
      outcome: "SELL_AT_OTHER_MANDI",
      rangeLow: sellOtherRange.low,
      rangeHigh: sellOtherRange.high,
      confidence: bestOther ? "High" : "Low",
      targetMandi: bestOther?.name,
    },
  };

  const validSparkline = history6m.points
    .filter((pt) => pt.modal !== null)
    .slice(-24);

  const firstModal = validSparkline[0]?.modal ?? latestBhopal.modal;
  const lastModal =
    validSparkline[validSparkline.length - 1]?.modal ?? latestBhopal.modal;

  const cityACalc = breakdown({
    price: latestBhopal.modal,
    quantity: 10,
    commissionPct: 0.02,
    mandiFeePct: 0.01,
    shrinkagePct: 0.01,
    tripTransportTotal: 500,
    loadingPerQtl: 20,
    seasonCost: 0,
  });

  const cityBPrice = latestIndore?.modal ?? latestBhopal.modal;
  const cityBCalc = breakdown({
    price: cityBPrice,
    quantity: 10,
    commissionPct: 0.02,
    mandiFeePct: 0.01,
    shrinkagePct: 0.01,
    tripTransportTotal: 1000,
    loadingPerQtl: 20,
    seasonCost: 0,
  });

  const cityATotalNet = cityACalc.valid ? Math.round(cityACalc.netRealisation) : 0;
  const cityBTotalNet = cityBCalc.valid ? Math.round(cityBCalc.netRealisation) : 0;

  const sampleCropIds = ["wheat", "paddy", "gram"] as const;
  const sampleCrops = sampleCropIds
    .map((id) => getCropById(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .map((c) => ({ id: c.id, nameEn: c.nameEn, nameHi: c.nameHi }));

  return {
    dashboard: {
      crop,
      mandiNameEn: primaryMandi?.nameEn ?? "Bhopal",
      mandiNameHi: primaryMandi?.nameHi ?? "भोपाल",
      latestPrice: latestBhopal,
      sparklinePoints: validSparkline,
      weather,
      decision,
      optionViews,
      breakdown: {
        currentNet,
        bestOtherMandiName: bestOther?.name ?? null,
        bestOtherNet: bestOther?.netPerQuintal ?? null,
        storageCostPerQtl,
        interestCostPerQtl,
        annualInterestPct: 7,
      },
      seasonSpentTotal: 0,
      seasonExpenseCount: 0,
      isDemo: true,
    },
    profitCompare: {
      cityALabelEn: "Bhopal",
      cityALabelHi: "भोपाल",
      cityANetPerQtl: cityACalc.valid ? Math.round(cityACalc.netPerQuintal) : 0,
      cityATotalNet,
      cityBLabelEn: "Indore",
      cityBLabelHi: "इंदौर",
      cityBNetPerQtl: cityBCalc.valid ? Math.round(cityBCalc.netPerQuintal) : 0,
      cityBTotalNet,
      diffTotal: cityBTotalNet - cityATotalNet,
      cityAGross: cityACalc.valid ? Math.round(cityACalc.gross) : 0,
      cityATotalCharges: cityACalc.valid
        ? Math.round(cityACalc.totalSellingCharges)
        : 0,
    },
    sparklineDelta: Math.round(lastModal - firstModal),
    weatherDays: weather?.days.slice(0, 3) ?? [],
    weatherFetchedAt: weather?.fetchedAt ?? latestBhopal.fetchedAt,
    weatherSource: weather?.source ?? "Open-Meteo (Demo)",
    warehouseSample: matchingWarehouse,
    plannerOutput,
    sampleCrops,
  };
}
