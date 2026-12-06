"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { motion, useReducedMotion } from "motion/react";
import type { HomeDashboardData, DecisionOptionView } from "@/hooks/use-home-dashboard";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import { formatDateForLocale } from "@/lib/season";
import {
  CROPS,
  getCropById,
  getHistory,
  getLatestPrice,
  getLatestPricesForCrop,
  getMandisInDistrict,
  getMandisInState,
  listAllMandis,
  listWarehouses,
} from "@/lib/data";
import { getMspForCrop } from "@/lib/data/msp";
import {
  backtest,
  evaluateDecision,
  forecastSeries,
  netPerQuintal,
  type BacktestResult,
} from "@/lib/engine";
import type {
  Decision,
  DecisionOutcome,
  PriceRecord,
  PriceSeries,
  Warehouse,
} from "@/lib/types";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/lib/utils";
import { Shimmer, springTransition } from "@/components/motion";
import {
  AIDisclaimer,
  CropCombobox,
  EmptyState,
  Glass,
  HeadlineDot,
  LastUpdated,
  SkeletonCard,
} from "@/components/ui";
import { DecisionCard } from "@/components/home/decision-card";
import { AccuracyPanel } from "./accuracy-panel";
import { StorageAssumptions } from "./storage-assumptions";

const Forecast7dView = dynamic(
  () => import("./forecast-7d-view").then((m) => m.Forecast7dView),
  {
    ssr: false,
    loading: () => <Shimmer rounded="card" className="h-[280px] w-full" />,
  }
);

const HistoryAnalysisView = dynamic(
  () => import("./history-analysis-view").then((m) => m.HistoryAnalysisView),
  {
    ssr: false,
    loading: () => <Shimmer rounded="card" className="h-[280px] w-full" />,
  }
);
import { StoreSellStepper } from "./store-sell-stepper";
import { TrendingUp } from "lucide-react";

type HorizonTab = "days7" | "month1" | "months6" | "year1";

interface FetchedAdviceData {
  key: string;
  latest: PriceRecord | null;
  allCropPrices: ReadonlyArray<PriceRecord>;
  series1m: PriceSeries | null;
  series6m: PriceSeries | null;
  series12m: PriceSeries | null;
  warehouses: ReadonlyArray<Warehouse>;
}

function toNonNegative(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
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

export function AdviceWorkspace() {
  const { locale, t } = useI18n();
  const a = t.advicePage;
  const su = t.seasonUi;
  const { today } = useToday();
  const asOfLabel = `${su.asOfPrefix} ${formatDateForLocale(today, locale, "full")}${su.asOfSuffix ? ` ${su.asOfSuffix}` : ""}`;
  const prefersReduced = useReducedMotion();

  const cropId = useAppStore((s) => s.crop);
  const setCrop = useAppStore((s) => s.setCrop);
  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);
  const demoMode = useAppStore((s) => s.demoMode);

  const allMandis = listAllMandis();
  const primaryMandi = React.useMemo(() => {
    const byDist = districtCode ? getMandisInDistrict(districtCode) : [];
    const byState = stateCode ? getMandisInState(stateCode) : [];
    return byDist[0] ?? byState[0] ?? allMandis[0];
  }, [districtCode, stateCode, allMandis]);
  const mandiId = primaryMandi?.id ?? "bhopal";

  const [activeTab, setActiveTab] = React.useState<HorizonTab>("days7");
  const horizonTabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const [fetched, setFetched] = React.useState<FetchedAdviceData | null>(null);

  const requestKey = `${cropId}:${mandiId}:${stateCode}:${demoMode}`;
  const isLoading = fetched?.key !== requestKey;

  const [selectedWarehouseId, setSelectedWarehouseId] = React.useState<string>("");
  const [storageRateInput, setStorageRateInput] = React.useState<string>("15");
  const [monthsInput, setMonthsInput] = React.useState<string>("1");
  const [interestInput, setInterestInput] = React.useState<string>("7");

  const [backtestState, setBacktestState] = React.useState<{
    key: string;
    result: BacktestResult;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    const mode = demoMode ? "demo" : "live";
    const cropMeta = getCropById(cropId);

    async function load() {
      const [latest, allCropPrices, series1m, series6m, series12m, warehouses] =
        await Promise.all([
          getLatestPrice(cropId, mandiId, mode),
          getLatestPricesForCrop(cropId, mode),
          getHistory(cropId, mandiId, 1, mode),
          getHistory(cropId, mandiId, 6, mode),
          getHistory(cropId, mandiId, 12, mode),
          listWarehouses({ state: stateCode || undefined }, mode),
        ]);
      if (!active) return;

      const defaultWh =
        warehouses.find((w) =>
          cropMeta?.storable ? w.type === "dry" : w.type === "cold"
        ) ?? warehouses[0];

      if (defaultWh) {
        setSelectedWarehouseId(defaultWh.id);
        setStorageRateInput(String(Math.round(defaultWh.pricePerMonth / 10)));
      }

      setFetched({
        key: requestKey,
        latest,
        allCropPrices,
        series1m,
        series6m,
        series12m,
        warehouses,
      });
    }

    load();
    return () => {
      active = false;
    };
  }, [cropId, mandiId, stateCode, demoMode, requestKey]);

  const cropMeta = getCropById(cropId) ?? CROPS[0];

  const handleWarehouseChange = (warehouseId: string) => {
    setSelectedWarehouseId(warehouseId);
    const found = fetched?.warehouses.find((w) => w.id === warehouseId);
    if (found) {
      setStorageRateInput(String(Math.round(found.pricePerMonth / 10)));
    }
  };

  const hasNegativeInput = React.useMemo(() => {
    const nums = [storageRateInput, monthsInput, interestInput].map((v) =>
      v.trim() === "" ? 0 : Number(v)
    );
    return nums.some((n) => Number.isFinite(n) && n < 0);
  }, [storageRateInput, monthsInput, interestInput]);

  const storageRatePerQtlMonth = toNonNegative(storageRateInput);
  const monthsToStore = toNonNegative(monthsInput);
  const annualInterestPct = Math.min(100, toNonNegative(interestInput));

  const computed = React.useMemo(() => {
    if (!fetched || !fetched.latest || !cropMeta) return null;

    const latest = fetched.latest;
    const baseSeries =
      fetched.series12m ?? fetched.series6m ?? fetched.series1m;

    const currentNet = Math.round(
      netPerQuintal({
        price: latest.modal,
        commissionPct: 0.02,
        mandiFeePct: 0.01,
        shrinkagePct: 0.01,
        transportPerQtl: 0,
        loadingPerQtl: 20,
      })
    );
    const currentLow = Math.round(
      netPerQuintal({
        price: latest.min,
        commissionPct: 0.02,
        mandiFeePct: 0.01,
        shrinkagePct: 0.01,
        transportPerQtl: 0,
        loadingPerQtl: 20,
      })
    );
    const currentHigh = Math.round(
      netPerQuintal({
        price: latest.max,
        commissionPct: 0.02,
        mandiFeePct: 0.01,
        shrinkagePct: 0.01,
        transportPerQtl: 0,
        loadingPerQtl: 20,
      })
    );

    const otherMandisWithBounds = fetched.allCropPrices
      .filter((r) => r.mandi !== mandiId)
      .map((r) => {
        const netModal = Math.round(
          netPerQuintal({
            price: r.modal,
            commissionPct: 0.02,
            mandiFeePct: 0.01,
            shrinkagePct: 0.01,
            transportPerQtl: 80,
            loadingPerQtl: 20,
          })
        );
        const netLow = Math.round(
          netPerQuintal({
            price: r.min,
            commissionPct: 0.02,
            mandiFeePct: 0.01,
            shrinkagePct: 0.01,
            transportPerQtl: 80,
            loadingPerQtl: 20,
          })
        );
        const netHigh = Math.round(
          netPerQuintal({
            price: r.max,
            commissionPct: 0.02,
            mandiFeePct: 0.01,
            shrinkagePct: 0.01,
            transportPerQtl: 80,
            loadingPerQtl: 20,
          })
        );
        return {
          name: r.mandi,
          netPerQuintal: netModal,
          netLow,
          netHigh,
        };
      })
      .sort((x, y) => y.netPerQuintal - x.netPerQuintal);

    const bestOther = otherMandisWithBounds[0] ?? null;
    const totalStorageCost = Math.round(
      storageRatePerQtlMonth * monthsToStore
    );
    const annualRateDecimal = annualInterestPct / 100;
    const interestCost = Number(
      (currentNet * annualRateDecimal * (monthsToStore / 12)).toFixed(1)
    );

    const horizonDays = Math.min(
      365,
      Math.max(7, Math.round(Math.max(1, monthsToStore) * 30))
    );

    const validHistoryPoints = (baseSeries?.points ?? []).filter(
      (pt) => pt.modal !== null && Number.isFinite(pt.modal)
    );
    const hasEnoughHistory = validHistoryPoints.length >= 14;

    const forecast7d =
      hasEnoughHistory && baseSeries
        ? forecastSeries(baseSeries, 7)
        : {
            days: [],
            confidence: "Low" as const,
            reason: a.notEnoughHistoryYet,
            method: "moving_avg_trend_seasonal" as const,
            pastAccuracyMape: null,
            demo: latest.demo,
          };

    const forecastAfterStorageSeries =
      hasEnoughHistory && baseSeries ? forecastSeries(baseSeries, horizonDays) : null;

    const targetDay =
      forecastAfterStorageSeries && forecastAfterStorageSeries.days.length > 0
        ? forecastAfterStorageSeries.days[
            forecastAfterStorageSeries.days.length - 1
          ]
        : null;

    const storageForecastSummary =
      targetDay && forecastAfterStorageSeries
        ? {
            low: targetDay.low,
            mid: Math.round((targetDay.low + targetDay.high) / 2),
            high: targetDay.high,
            confidence: forecastAfterStorageSeries.confidence,
            reason: forecastAfterStorageSeries.reason,
          }
        : null;

    const rawDecision = evaluateDecision({
      crop: {
        id: cropMeta.id,
        storable: cropMeta.storable,
        perishable: cropMeta.perishable,
      },
      quantity: 10,
      currentMandi: {
        name: primaryMandi?.nameEn ?? mandiId,
        netPerQuintal: currentNet,
      },
      otherMandis: otherMandisWithBounds.map((m) => ({
        name: m.name,
        netPerQuintal: m.netPerQuintal,
      })),
      forecastAfterStorage: storageForecastSummary,
      storageCostPerQtl: storageRatePerQtlMonth,
      storageMonths: monthsToStore,
      annualInterestRate: annualRateDecimal,
    });

    const mspRec = getMspForCrop(cropMeta.id);
    let decision: Decision = rawDecision;
    if (!hasEnoughHistory) {
      let mspComparison: string;
      if (mspRec && mspRec.pricePerQuintal !== null) {
        const diff = latest.modal - mspRec.pricePerQuintal;
        mspComparison =
          diff >= 0
            ? `Latest rate ₹${latest.modal}/qtl is ₹${diff}/qtl above MSP ₹${mspRec.pricePerQuintal}/qtl.`
            : `Latest rate ₹${latest.modal}/qtl is ₹${Math.abs(diff)}/qtl below MSP ₹${mspRec.pricePerQuintal}/qtl.`;
      } else {
        mspComparison = `Latest rate ₹${latest.modal}/qtl (MSP: Abhi data nahi mila).`;
      }
      decision = {
        ...rawDecision,
        confidence: "Low",
        reason: `${a.notEnoughHistoryYet} — ${mspComparison}`,
      };
    }

    const sellNowRange = ensureRange(currentLow, currentHigh);
    const sellOtherRange = bestOther
      ? ensureRange(bestOther.netLow, bestOther.netHigh)
      : sellNowRange;
    const storeRange = targetDay
      ? ensureRange(
          targetDay.low - totalStorageCost - interestCost,
          targetDay.high - totalStorageCost - interestCost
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
          cropMeta.storable === true && cropMeta.perishable !== true
            ? decision.outcome === "STORE"
              ? decision.confidence
              : forecastAfterStorageSeries?.confidence ?? "Low"
            : "Low",
      },
      SELL_AT_OTHER_MANDI: {
        outcome: "SELL_AT_OTHER_MANDI",
        rangeLow: sellOtherRange.low,
        rangeHigh: sellOtherRange.high,
        confidence: bestOther ? "High" : "Low",
        targetMandi: bestOther?.name,
      },
    };

    const dashboardData: HomeDashboardData = {
      crop: cropMeta,
      mandiNameEn: primaryMandi?.nameEn ?? mandiId,
      mandiNameHi: primaryMandi?.nameHi ?? mandiId,
      latestPrice: latest,
      sparklinePoints: [],
      weather: null,
      decision,
      optionViews,
      breakdown: {
        currentNet,
        bestOtherMandiName: bestOther?.name ?? null,
        bestOtherNet: bestOther?.netPerQuintal ?? null,
        storageCostPerQtl: totalStorageCost,
        interestCostPerQtl: interestCost,
        annualInterestPct,
      },
      seasonSpentTotal: 0,
      seasonExpenseCount: 0,
      isDemo: latest.demo,
    };

    return {
      dashboardData,
      forecast7d,
      storageForecastSummary,
      currentNet,
      totalStorageCost,
      interestCost,
      baseSeries,
    };
  }, [
    fetched,
    cropMeta,
    mandiId,
    primaryMandi,
    storageRatePerQtlMonth,
    monthsToStore,
    annualInterestPct,
    a.notEnoughHistoryYet,
  ]);

  const tabItems: ReadonlyArray<{ id: HorizonTab; label: string }> = [
    { id: "days7", label: a.tabs.days7 },
    { id: "month1", label: a.tabs.month1 },
    { id: "months6", label: a.tabs.months6 },
    { id: "year1", label: a.tabs.year1 },
  ];

  const activeBacktestResult =
    backtestState && backtestState.key === requestKey
      ? backtestState.result
      : null;

  const handleRunBacktest = () => {
    const targetSeries = computed?.baseSeries ?? null;
    if (!targetSeries) return;
    const res = backtest(targetSeries, 7);
    setBacktestState({ key: requestKey, result: res });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header + Crop selector */}
      <Glass variant="frost" diaryLines className="p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">{a.eyebrow}</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
              <HeadlineDot text={a.title} dotSize="lg" />
            </h1>
            <p className="mt-2 max-w-2xl text-base text-ink-muted">
              {a.subtitle}
            </p>
            <p className="mt-1.5 text-xs font-semibold text-ink-muted">
              {asOfLabel}
            </p>
          </div>

          <div className="w-full sm:w-[260px]">
            <p className="mb-1 text-xs font-semibold tracking-wider uppercase text-ink-muted">
              {a.cropLabel}
            </p>
            <CropCombobox
              ariaLabel={a.cropLabel}
              value={cropId}
              onChange={(val) => {
                if (val) setCrop(val);
              }}
            />
          </div>
        </div>
      </Glass>

      {isLoading ? (
        <div className="flex flex-col gap-5">
          <SkeletonCard className="min-h-[280px]" />
          <SkeletonCard className="min-h-[220px]" />
        </div>
      ) : !computed ? (
        <Glass variant="frost" className="p-6">
          <EmptyState icon={TrendingUp} message={a.noDataText} />
        </Glass>
      ) : (
        <>
          {/* Top DecisionCard + Store-or-Sell Stepper */}
          <DecisionCard
            data={computed.dashboardData}
            locale={locale}
            t={t}
            className="w-full"
            layoutId="advice-decision-seg"
            footerSlot={
              <StoreSellStepper
                t={t}
                storable={
                  computed.dashboardData.crop.storable === true &&
                  computed.dashboardData.crop.perishable !== true
                }
                recommendedOutcome={computed.dashboardData.decision.outcome}
                expectedAfterStorageMid={
                  computed.storageForecastSummary?.mid ?? null
                }
                expectedAfterStorageLow={
                  computed.storageForecastSummary?.low ?? null
                }
                expectedAfterStorageHigh={
                  computed.storageForecastSummary?.high ?? null
                }
                currentNet={computed.currentNet}
                storageCostTotal={computed.totalStorageCost}
                interestCost={computed.interestCost}
              />
            }
          />

          {/* Editable Storage Assumptions */}
          <StorageAssumptions
            t={t}
            warehouses={fetched.warehouses}
            selectedWarehouseId={selectedWarehouseId}
            onWarehouseChange={handleWarehouseChange}
            storageRatePerQtlMonth={storageRateInput}
            onStorageRateChange={setStorageRateInput}
            monthsToStore={monthsInput}
            onMonthsChange={setMonthsInput}
            annualInterestPct={interestInput}
            onInterestChange={setInterestInput}
            hasNegativeInput={hasNegativeInput}
          />

          {/* Sliding Horizon Tabs */}
          <div
            role="tablist"
            aria-label={a.title}
            className="glass-clear inline-flex w-full flex-wrap items-center gap-1 rounded-full p-1 sm:w-fit"
          >
            {tabItems.map((tab, idx) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    horizonTabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => {
                    let nextIdx = -1;
                    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                      nextIdx = (idx + 1) % tabItems.length;
                    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                      nextIdx = (idx - 1 + tabItems.length) % tabItems.length;
                    } else if (e.key === "Home") {
                      nextIdx = 0;
                    } else if (e.key === "End") {
                      nextIdx = tabItems.length - 1;
                    }
                    if (nextIdx >= 0) {
                      e.preventDefault();
                      setActiveTab(tabItems[nextIdx].id);
                      horizonTabRefs.current[nextIdx]?.focus();
                    }
                  }}
                  className={cn(
                    "relative flex min-h-[44px] flex-1 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer sm:flex-initial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                    isActive ? "text-ink" : "text-ink-muted hover:text-ink"
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="advice-horizon-tab"
                      transition={springTransition(prefersReduced, "snappy")}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border border-ink/20 bg-blue shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Horizon Content */}
          {activeTab === "days7" && (
            <Forecast7dView
              t={t}
              locale={locale}
              forecast={computed.forecast7d}
              currentModal={computed.dashboardData.latestPrice.modal}
            />
          )}

          {activeTab === "month1" && (
            <HistoryAnalysisView
              t={t}
              locale={locale}
              series={fetched.series1m}
            />
          )}

          {activeTab === "months6" && (
            <HistoryAnalysisView
              t={t}
              locale={locale}
              series={fetched.series6m}
            />
          )}

          {activeTab === "year1" && (
            <HistoryAnalysisView
              t={t}
              locale={locale}
              series={fetched.series12m}
            />
          )}

          {/* How accurate is this? (Backtest panel) */}
          <AccuracyPanel
            t={t}
            backtestResult={activeBacktestResult}
            windowPointCount={computed.baseSeries?.points.length ?? 0}
            hasHistory={Boolean(computed.baseSeries)}
            onRunBacktest={handleRunBacktest}
          />

          {/* AI Disclaimer + Last updated + Range note */}
          <Glass variant="clear" className="flex flex-col gap-3 p-4 sm:p-5">
            <LastUpdated
              prefix={t.foundation.lastUpdatedPrefix}
              timestamp={new Date(
                computed.dashboardData.latestPrice.fetchedAt
              ).toLocaleString("en-IN", {
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              })}
              source={computed.dashboardData.latestPrice.source}
            />
            <p className="text-sm font-semibold text-ink">
              {a.expectedRangeNote}
            </p>
            <AIDisclaimer />
          </Glass>
        </>
      )}
    </div>
  );
}
