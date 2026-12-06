"use client";

import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { DecisionOptionView } from "@/hooks/use-home-dashboard";
import type { HomeDashboardData } from "@/hooks/use-home-dashboard";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import type { DecisionOutcome } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  AIDisclaimer,
  ConfidenceBadge,
  DemoDataChip,
  Glass,
} from "@/components/ui";
import { CountUp, springTransition } from "@/components/motion";

export interface DecisionCardProps {
  data: HomeDashboardData;
  locale: Locale;
  t: TranslationDictionary;
  className?: string;
  layoutId?: string;
  footerSlot?: React.ReactNode;
  compact?: boolean;
  hideDisclaimer?: boolean;
  headerSeasonLabel?: string;
}

export function DecisionCard({
  data,
  locale,
  t,
  className,
  layoutId = "home-decision-seg",
  footerSlot,
  compact = false,
  hideDisclaimer = false,
  headerSeasonLabel,
}: DecisionCardProps) {
  const prefersReduced = useReducedMotion();
  const d = t.homeDashboard.decision;
  const recommended = data.decision.outcome;

  const [picked, setPicked] = React.useState<{
    outcome: DecisionOutcome;
    base: DecisionOutcome;
  } | null>(null);
  const selectedOutcome =
    picked && picked.base === recommended ? picked.outcome : recommended;
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const activeView: DecisionOptionView = data.optionViews[selectedOutcome];
  const cropName = locale === "hi" ? data.crop.nameHi : data.crop.nameEn;

  const confidenceLabels = {
    High: d.confidenceHigh,
    Medium: d.confidenceMedium,
    Low: d.confidenceLow,
  } as const;

  const tabs: ReadonlyArray<{ outcome: DecisionOutcome; label: string }> = [
    { outcome: "SELL_NOW", label: d.sellNow },
    { outcome: "STORE", label: d.store },
    { outcome: "SELL_AT_OTHER_MANDI", label: d.sellOther },
  ];

  const getOptionReason = (): string => {
    if (selectedOutcome === "STORE") {
      if (!data.crop.storable) {
        return d.perishableNote;
      }
      return `${d.storeReasonPrefix} ₹${activeView.rangeLow.toLocaleString(
        "en-IN"
      )}–₹${activeView.rangeHigh.toLocaleString("en-IN")}.`;
    }
    if (selectedOutcome === "SELL_AT_OTHER_MANDI") {
      const target = activeView.targetMandi ?? data.breakdown.bestOtherMandiName ?? "";
      return `${d.sellOtherReasonPrefix} ${target ? `${target} — ` : ""}₹${activeView.rangeLow.toLocaleString(
        "en-IN"
      )}–₹${activeView.rangeHigh.toLocaleString("en-IN")}.`;
    }
    return d.sellNowReason;
  };

  return (
    <motion.div
      layout={!prefersReduced}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className={className ?? "lg:col-span-7"}
    >
      <Glass
        variant={compact ? "solid-frost" : "frost"}
        diaryLines={!compact}
        className={cn(
          "flex h-full flex-col justify-between",
          compact ? "gap-3.5 p-4" : "gap-5 p-5 sm:p-7"
        )}
      >
        <div className={cn("flex flex-col", compact ? "gap-3" : "gap-4")}>
          {/* Eyebrow + Demo badge (or clean compact crop + season header) */}
          {compact ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-ink">{cropName}</p>
              {headerSeasonLabel && (
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  {headerSeasonLabel}
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow">
                {d.eyebrowPrefix} · {cropName}
              </p>
              <div className="flex items-center gap-2">
                {data.isDemo && (
                  <DemoDataChip label={t.foundation.demoChip} />
                )}
              </div>
            </div>
          )}

          {/* 3-State Segmented Glass Control */}
          <div
            role="tablist"
            aria-label={d.eyebrowPrefix}
            className={cn(
              "inline-flex w-full items-center rounded-full p-1",
              compact
                ? "grid grid-cols-3 gap-0.5 border border-ink/12 bg-ivory/90"
                : "glass-clear flex-wrap gap-1 sm:w-fit"
            )}
          >
            {tabs.map((tab, idx) => {
              const isSelected = selectedOutcome === tab.outcome;
              const isRecommended = recommended === tab.outcome;

              return (
                <button
                  key={tab.outcome}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() =>
                    setPicked({ outcome: tab.outcome, base: recommended })
                  }
                  onKeyDown={(e) => {
                    let nextIdx = -1;
                    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                      nextIdx = (idx + 1) % tabs.length;
                    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                      nextIdx = (idx - 1 + tabs.length) % tabs.length;
                    } else if (e.key === "Home") {
                      nextIdx = 0;
                    } else if (e.key === "End") {
                      nextIdx = tabs.length - 1;
                    }
                    if (nextIdx >= 0) {
                      e.preventDefault();
                      setPicked({ outcome: tabs[nextIdx].outcome, base: recommended });
                      tabRefs.current[nextIdx]?.focus();
                    }
                  }}
                  className={cn(
                    "relative flex items-center justify-center rounded-full font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                    compact
                      ? "min-h-[38px] gap-1 px-1.5 py-1.5 text-[11px] leading-[1.2] text-center"
                      : "min-h-[44px] flex-1 gap-1.5 px-3.5 py-2 text-xs sm:flex-initial sm:text-sm",
                    isSelected ? "text-ink" : "text-ink-muted hover:text-ink"
                  )}
                >
                  {isSelected && (
                    <motion.span
                      layoutId={layoutId}
                      transition={springTransition(prefersReduced, "snappy")}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border border-ink/20 bg-blue shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  {isRecommended && (
                    <span
                      title={d.recommendedTag}
                      aria-label={d.recommendedTag}
                      className="relative z-10 inline-block h-2 w-2 shrink-0 rounded-full bg-lime ring-1 ring-ink/35"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Range + Confidence + Reason */}
          <motion.div
            key={selectedOutcome}
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className={cn("flex flex-col", compact ? "gap-2" : "gap-3")}
          >
            <div className={cn("flex flex-wrap items-baseline", compact ? "gap-2" : "gap-3")}>
              <p
                className={
                  compact
                    ? "font-num text-[1.75rem] leading-none font-extrabold tracking-tight text-ink"
                    : "key-number text-ink"
                }
              >
                ₹<CountUp value={activeView.rangeLow} from={activeView.rangeLow} />–₹
                <CountUp value={activeView.rangeHigh} from={activeView.rangeHigh} />
              </p>
              <span className="text-xs font-semibold text-ink-muted sm:text-sm">
                {d.perQuintal}
              </span>
            </div>

            <div>
              <ConfidenceBadge
                level={activeView.confidence}
                label={confidenceLabels[activeView.confidence]}
              />
            </div>

            <p
              className={
                compact
                  ? "line-clamp-2 text-xs leading-relaxed text-ink-muted"
                  : "text-base text-ink-muted"
              }
            >
              {getOptionReason()}
            </p>
          </motion.div>

          {/* Expandable "See why ●" Drawer (hidden in compact Hero phone mode) */}
          {!compact && (
            <div>
            <button
              type="button"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((o) => !o)}
              className={cn(
                "inline-flex cursor-pointer items-center rounded-full border border-ink/15 bg-white/75 font-semibold text-ink transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                compact
                  ? "min-h-[36px] gap-1.5 px-3 py-1 text-xs"
                  : "min-h-[44px] gap-2 px-4 py-2 text-sm"
              )}
            >
              <span>{drawerOpen ? d.hideWhy : d.seeWhy}</span>
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full bg-lime ring-1 ring-ink/35"
              />
              {drawerOpen ? (
                <ChevronUp className="h-4 w-4 text-ink" strokeWidth={1.5} />
              ) : (
                <ChevronDown className="h-4 w-4 text-ink" strokeWidth={1.5} />
              )}
            </button>

            <AnimatePresence initial={false}>
              {drawerOpen && (
                <motion.div
                  initial={
                    prefersReduced
                      ? { opacity: 1 }
                      : { opacity: 0, height: 0 }
                  }
                  animate={{ opacity: 1, height: "auto" }}
                  exit={
                    prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }
                  }
                  transition={{ duration: 0.22 }}
                  className="overflow-hidden"
                >
                  <Glass
                    variant="clear"
                    className="mt-3 grid grid-cols-1 gap-3 p-4 sm:grid-cols-2"
                  >
                    <div>
                      <p className="text-xs text-ink-muted">{d.currentNetLabel}</p>
                      <p className="font-display text-lg font-extrabold tabular-nums text-ink">
                        ₹{data.breakdown.currentNet.toLocaleString("en-IN")}/qtl
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-ink-muted">{d.bestOtherLabel}</p>
                      <p className="font-display text-lg font-extrabold tabular-nums text-ink">
                        {data.breakdown.bestOtherNet !== null
                          ? `₹${data.breakdown.bestOtherNet.toLocaleString("en-IN")}/qtl (${data.breakdown.bestOtherMandiName})`
                          : "—"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-ink-muted">{d.storageCostLabel}</p>
                      <p className="font-display text-lg font-extrabold tabular-nums text-ink">
                        ₹{data.breakdown.storageCostPerQtl.toLocaleString("en-IN")}/qtl
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-ink-muted">{d.interestLabel}</p>
                      <p className="font-display text-lg font-extrabold tabular-nums text-ink">
                        ₹{data.breakdown.interestCostPerQtl.toLocaleString("en-IN")}/qtl
                      </p>
                    </div>

                    {data.decision.assumptions.length > 0 && (
                      <div className="border-t border-ink/12 pt-2 sm:col-span-2">
                        <p className="eyebrow">{d.assumptionsLabel}</p>
                        <ul className="mt-1 list-disc pl-4 text-xs text-ink-muted">
                          {data.decision.assumptions.map((a) => (
                            <li key={a}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </Glass>
                </motion.div>
              )}
            </AnimatePresence>
            </div>
          )}
        </div>

        {footerSlot}
        {!hideDisclaimer && <AIDisclaimer />}
      </Glass>
    </motion.div>
  );
}
