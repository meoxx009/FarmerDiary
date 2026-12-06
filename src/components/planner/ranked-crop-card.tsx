"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import type { PlannerCropResult, RiskBand } from "@/lib/engine";
import { formatInr, formatLastUpdatedTime } from "@/lib/format";
import type { SeasonId } from "@/lib/season";
import { cn } from "@/lib/utils";
import { Shimmer } from "@/components/motion";
import { InViewMount } from "./in-view-mount";
import {
  ConfidenceBadge,
  DemoDataChip,
  Glass,
  Input,
  Label,
  LastUpdated,
  SegmentedControl,
} from "@/components/ui";

const CropMarketChart = dynamic(
  () => import("./crop-market-chart").then((m) => m.CropMarketChart),
  {
    ssr: false,
    loading: () => <Shimmer rounded="card" className="h-[190px] w-full" />,
  }
);

type CropCardTab = "market" | "profit" | "risk" | "timeline";

const SOWING_MONTHS: Record<SeasonId, ReadonlyArray<number>> = {
  kharif: [6, 7],
  rabi: [10, 11, 12],
  zaid: [3, 4],
};

const HARVEST_MONTHS: Record<SeasonId, ReadonlyArray<number>> = {
  kharif: [9, 10],
  rabi: [3, 4],
  zaid: [5, 6],
};

export interface RankedCropCardProps {
  crop: PlannerCropResult;
  planningSeason: SeasonId;
  yieldInputValue: string;
  costInputValue: string;
  onInlineYieldChange: (cropId: string, val: string) => void;
  onInlineCostChange: (cropId: string, val: string) => void;
  defaultExpanded?: boolean;
}

function RiskBandChip({
  band,
  label,
}: {
  band: RiskBand | null;
  label: string;
}) {
  if (!band) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold text-ink",
        band === "Low" && "border-ink/20 bg-blue-soft",
        band === "Medium" && "border-ink/20 bg-white",
        band === "High" && "border-warn/40 bg-white"
      )}
    >
      {band === "High" && (
        <AlertTriangle className="h-3 w-3 text-warn" strokeWidth={1.8} />
      )}
      <span>{label}</span>
    </span>
  );
}

export function RankedCropCard({
  crop,
  planningSeason,
  yieldInputValue,
  costInputValue,
  onInlineYieldChange,
  onInlineCostChange,
  defaultExpanded = false,
}: RankedCropCardProps) {
  const { locale, t } = useI18n();
  const pp = t.plannerPage;
  const [expanded, setExpanded] = React.useState(defaultExpanded);
  const [activeTab, setActiveTab] = React.useState<CropCardTab>("market");

  const cropName = locale === "hi" ? crop.cropNameHi : crop.cropNameEn;
  const numLocale = locale === "hi" ? "hi-IN" : "en-IN";

  const marketMethodLabel =
    crop.market.method === "seasonal history"
      ? pp.marketMethods.seasonalHistory
      : crop.market.method === "trend baseline, limited history"
        ? pp.marketMethods.trendBaseline
        : pp.marketMethods.noData;

  const momentumText = (() => {
    const mom = crop.market.momentum;
    if (mom.pctDiff === null || mom.direction === "unavailable") {
      return pp.momentumUnavailable;
    }
    const formatted = new Intl.NumberFormat(numLocale, {
      maximumFractionDigits: 1,
    }).format(Math.abs(mom.pctDiff));
    if (mom.direction === "above") {
      return pp.momentumAbove.replace("{pct}", formatted);
    }
    if (mom.direction === "below") {
      return pp.momentumBelow.replace("{pct}", `-${formatted}`);
    }
    return pp.momentumNear.replace(
      "{pct}",
      `${mom.pctDiff >= 0 ? "+" : "-"}${formatted}`
    );
  })();

  const sowingSet = new Set(SOWING_MONTHS[planningSeason]);
  const harvestSet = new Set(HARVEST_MONTHS[planningSeason]);

  return (
    <Glass
      variant="frost"
      data-testid={`planner-crop-card-${crop.cropId}`}
      className="flex flex-col gap-4 p-5 sm:p-6"
    >
      {/* Accordion Header */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              "inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2.5 text-xs font-extrabold tabular-nums text-ink",
              crop.rank === 1
                ? "border-ink/30 bg-lime"
                : "border-ink/18 bg-blue-soft"
            )}
          >
            #{crop.rank}
          </span>
          <div>
            <h3 className="font-display text-lg font-extrabold text-ink">
              {cropName}
            </h3>
            <p className="text-xs text-ink-muted">
              {pp.colPotential}:{" "}
              <strong className="tabular-nums text-ink">
                {crop.potentialIndex.toFixed(0)}/100
              </strong>{" "}
              ({pp.relativeLabel}) · {pp.colRisk}:{" "}
              <strong className="tabular-nums text-ink">
                {crop.risk.overall !== null ? `${crop.risk.overall}/100` : "—"}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {crop.risk.band && (
            <RiskBandChip
              band={crop.risk.band}
              label={pp.riskBands[crop.risk.band]}
            />
          )}
          <ConfidenceBadge
            level={crop.market.confidence}
            label={crop.market.confidence}
          />
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/12 bg-white text-ink">
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </div>
      </button>

      {expanded && (
        <div className="flex flex-col gap-4 border-t border-ink/12 pt-4">
          <SegmentedControl<CropCardTab>
            layoutId={`planner-tab-${crop.cropId}`}
            ariaLabel={cropName}
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: "market", label: pp.tabs.market },
              { value: "profit", label: pp.tabs.profit },
              { value: "risk", label: pp.tabs.risk },
              { value: "timeline", label: pp.tabs.timeline },
            ]}
          />

          {/* TAB 1: MARKET */}
          {activeTab === "market" && (
            <div
              data-testid={`tab-market-${crop.cropId}`}
              className="flex flex-col gap-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-[18px] border border-ink/12 bg-white/75 p-3.5">
                  <p className="eyebrow">{pp.expectedPriceLabel}</p>
                  <p className="mt-1 font-display text-lg font-extrabold tabular-nums text-ink">
                    {crop.market.range
                      ? `${formatInr(crop.market.range.low, locale)} – ${formatInr(crop.market.range.high, locale)}/qtl`
                      : pp.riskNotEnoughData}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {pp.marketMethodLabel}: <strong>{marketMethodLabel}</strong>
                  </p>
                </div>

                <div className="rounded-[18px] border border-ink/12 bg-white/75 p-3.5">
                  <p className="eyebrow">{pp.momentumLabel}</p>
                  <p className="mt-1 text-sm font-bold text-ink">
                    {momentumText}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {pp.historyCoverageLine
                      .replace("{days}", String(crop.market.historyDays))
                      .replace("{seasons}", String(crop.market.priorSeasons))}
                  </p>
                </div>

                <div className="rounded-[18px] border border-ink/12 bg-white/75 p-3.5">
                  <p className="eyebrow">{pp.mspLabel}</p>
                  <p className="mt-1 text-sm font-bold text-ink">
                    {crop.market.msp.available
                      ? crop.market.msp.label
                      : pp.mspNotLoaded}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {crop.market.msp.source}
                  </p>
                </div>
              </div>

              <p className="text-sm font-medium text-ink-muted">
                {crop.market.reason}
              </p>

              {crop.priceHistoryPoints && crop.priceHistoryPoints.length > 0 && (
                <InViewMount placeholderClassName="h-[190px] w-full">
                  <CropMarketChart
                    points={crop.priceHistoryPoints}
                    expectedRange={crop.market.range}
                    legendText={pp.priceBandLegend}
                  />
                </InViewMount>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                {crop.priceDemo && (
                  <DemoDataChip label={t.foundation.demoChip} />
                )}
                {crop.priceFetchedAt && (
                  <LastUpdated
                    prefix={t.foundation.lastUpdatedPrefix}
                    timestamp={formatLastUpdatedTime(crop.priceFetchedAt, locale)}
                    source={crop.priceSource}
                  />
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PROFIT */}
          {activeTab === "profit" && (
            <div
              data-testid={`tab-profit-${crop.cropId}`}
              className="flex flex-col gap-3 rounded-[20px] border border-ink/12 bg-white/70 p-4"
            >
              {crop.profit.status === "ready" ? (
                <div className="flex flex-col gap-2 text-sm text-ink">
                  <div className="flex items-baseline gap-2">
                    <span>{pp.profitRevenuePerAcre}</span>
                    <span className="receipt-leader" aria-hidden="true" />
                    <span className="font-bold tabular-nums">
                      {formatInr(crop.profit.perAcreRevenueRange.low, locale)} –{" "}
                      {formatInr(crop.profit.perAcreRevenueRange.high, locale)}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 text-ink-muted">
                    <span>- {pp.profitCostPerAcre}</span>
                    <span className="receipt-leader" aria-hidden="true" />
                    <span className="font-semibold tabular-nums">
                      {formatInr(crop.profit.costPerAcre, locale)}
                    </span>
                  </div>
                  <div className="mt-1 border-t border-ink/15 pt-2 flex items-baseline gap-2 font-bold">
                    <span>= {pp.profitNetPerAcre}</span>
                    <span className="receipt-leader" aria-hidden="true" />
                    <span className="font-display text-base tabular-nums">
                      {formatInr(crop.profit.perAcreRange.low, locale)} –{" "}
                      {formatInr(crop.profit.perAcreRange.high, locale)}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span>
                      {pp.profitNetTotal.replace(
                        "{acres}",
                        String(crop.profit.areaAcres)
                      )}
                    </span>
                    <span className="receipt-leader" aria-hidden="true" />
                    <span className="font-bold tabular-nums">
                      {formatInr(crop.profit.totalRange.low, locale)} –{" "}
                      {formatInr(crop.profit.totalRange.high, locale)}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 text-xs text-ink-muted">
                    <span>{pp.profitMarginRange}</span>
                    <span className="receipt-leader" aria-hidden="true" />
                    <span className="font-semibold tabular-nums">
                      {crop.profit.marginRange.low}% –{" "}
                      {crop.profit.marginRange.high}%
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-sm font-bold text-ink">
                    {crop.profit.status === "no_market_data"
                      ? pp.profitNoMarketNote
                      : crop.profit.status === "invalid_area"
                        ? pp.profitInvalidAreaNote
                        : pp.profitNeedsInputsNote}
                  </p>
                  {crop.profit.status === "needs_inputs" && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor={`inline-yield-${crop.cropId}`}>
                          {pp.yieldPerAcreLabel}
                        </Label>
                        <Input
                          id={`inline-yield-${crop.cropId}`}
                          type="number"
                          min="0"
                          step="0.5"
                          inputMode="decimal"
                          value={yieldInputValue}
                          onChange={(e) =>
                            onInlineYieldChange(crop.cropId, e.target.value)
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor={`inline-cost-${crop.cropId}`}>
                          {pp.costPerAcreLabel}
                        </Label>
                        <Input
                          id={`inline-cost-${crop.cropId}`}
                          type="number"
                          min="0"
                          inputMode="decimal"
                          value={costInputValue}
                          onChange={(e) =>
                            onInlineCostChange(crop.cropId, e.target.value)
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: RISK */}
          {activeTab === "risk" && (
            <div
              data-testid={`tab-risk-${crop.cropId}`}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[18px] border border-ink/12 bg-white/75 p-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-display text-xl font-extrabold tabular-nums text-ink">
                    {crop.risk.overall !== null
                      ? `${crop.risk.overall}/100`
                      : pp.riskNotEnoughData}
                  </span>
                  {crop.risk.band && (
                    <RiskBandChip
                      band={crop.risk.band}
                      label={pp.riskBands[crop.risk.band]}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    data-testid={`risk-factors-count-${crop.cropId}`}
                    className="rounded-full border border-ink/15 bg-white px-2.5 py-0.5 font-semibold tabular-nums text-ink-muted"
                  >
                    {pp.riskFactorsCount
                      .replace(
                        "{n}",
                        String(
                          crop.risk.categories.filter((c) => c.score !== null)
                            .length
                        )
                      )
                      .replace("{total}", String(crop.risk.categories.length))}
                  </span>
                  <span className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 font-bold tabular-nums text-ink">
                    {pp.riskDataCoverage.replace(
                      "{pct}",
                      crop.risk.coveragePct.toFixed(0)
                    )}
                  </span>
                  {crop.risk.lowDataLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-warn/40 bg-white px-2.5 py-0.5 font-bold text-warn">
                      <AlertTriangle className="h-3 w-3" strokeWidth={1.8} />
                      {pp.riskLowDataBanner}
                    </span>
                  )}
                </div>
              </div>

              {/* 5 Category rows */}
              <div className="flex flex-col gap-2">
                {crop.risk.categories.map((cat) => {
                  const isMissing = cat.score === null;
                  const isHigh = cat.band === "High";
                  const pct = cat.score ?? 0;

                  return (
                    <div
                      key={cat.id}
                      data-testid={`risk-cat-${crop.cropId}-${cat.id}`}
                      className={cn(
                        "flex flex-col gap-1.5 rounded-[16px] border p-3.5",
                        isMissing
                          ? "border-ink/10 bg-white/40 opacity-75"
                          : "border-ink/12 bg-white/80"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink">
                            {pp.riskCategories[cat.id]}
                          </span>
                          {(cat.id === "pestDisease" ||
                            cat.id === "inputCost" ||
                            cat.id === "marketAccessStorage") &&
                            cat.score !== null && (
                              <span
                                data-testid={`risk-guidance-${crop.cropId}-${cat.id}`}
                                className="rounded-full border border-ink/15 bg-blue-soft px-2 py-0.5 text-[10px] font-bold text-ink"
                              >
                                {pp.generalGuidanceTag}
                              </span>
                            )}
                          {cat.basis !== "General guidance (not verified)" && (
                            <span className="rounded-full border border-ink/12 bg-white px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                              {cat.basis}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {isMissing ? (
                            <span className="text-xs font-bold text-ink-muted">
                              {pp.riskNotEnoughData}
                            </span>
                          ) : (
                            <>
                              <span className="text-xs font-extrabold tabular-nums text-ink">
                                {cat.score}/100
                              </span>
                              {cat.band && (
                                <RiskBandChip
                                  band={cat.band}
                                  label={pp.riskBands[cat.band]}
                                />
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {!isMissing && (
                        <div className="h-2.5 w-full overflow-hidden rounded-full border border-ink/15 bg-white">
                          <div
                            style={{ width: `${pct}%` }}
                            className={cn(
                              "h-full transition-all duration-300",
                              isHigh ? "risk-bar-hatched" : "bg-blue"
                            )}
                          />
                        </div>
                      )}

                      <p className="text-xs text-ink-muted">{cat.reason}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: TIMELINE */}
          {activeTab === "timeline" && (
            <div
              data-testid={`tab-timeline-${crop.cropId}`}
              className="flex flex-col gap-3 rounded-[20px] border border-ink/12 bg-white/75 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-3 text-xs text-ink">
                  <span>
                    {pp.timelineSowing}: <strong>{crop.timeline.sowing}</strong>
                  </span>
                  <span>
                    {pp.timelineHarvest}:{" "}
                    <strong>{crop.timeline.harvest}</strong>
                  </span>
                </div>
                <span className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 text-[10px] font-bold text-ink">
                  {pp.timelineGeneralTag}
                </span>
              </div>

              {/* 12-month horizontal ribbon */}
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                {pp.monthsShort.map((mLabel, idx) => {
                  const monthNum = idx + 1;
                  const isSow = sowingSet.has(monthNum);
                  const isHarvest = harvestSet.has(monthNum);
                  return (
                    <div
                      key={mLabel}
                      className={cn(
                        "flex flex-col items-center justify-center rounded-[12px] border py-2 text-[11px] font-bold",
                        isHarvest
                          ? "border-ink/30 bg-lime text-ink"
                          : isSow
                            ? "border-ink/20 bg-blue text-ink"
                            : "border-ink/10 bg-white text-ink-muted"
                      )}
                    >
                      <span>{mLabel}</span>
                    </div>
                  );
                })}
              </div>

              {/* Storage & Warehouse link */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-3 text-xs">
                <p className="font-medium text-ink-muted">
                  {crop.perishable === true
                    ? pp.storagePerishable
                    : crop.storable === true
                      ? pp.storageStorable
                      : pp.storageUnknown}
                </p>
                {crop.storable === true && (
                  <Link
                    href="/warehouse"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-ink/20 bg-blue-soft/75 px-3 py-1 font-bold text-ink hover:bg-blue-soft"
                  >
                    <WarehouseIcon className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>{pp.warehouseLink}</span>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Glass>
  );
}
