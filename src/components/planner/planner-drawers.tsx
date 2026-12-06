"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { PLANNER_CONFIG, type PlannerOutput } from "@/lib/engine";

export function WhyRankingDrawer({
  open,
  onOpenChange,
  output,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  output: PlannerOutput;
}) {
  const { t } = useI18n();
  const pp = t.plannerPage;
  const lambda = PLANNER_CONFIG.riskPreferenceLambda.values[output.riskPreference];
  const weights = PLANNER_CONFIG.categoryWeights.weights;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[55] bg-ink/25 backdrop-blur-xs" />
        <Dialog.Content
          data-testid="why-ranking-drawer"
          className="glass-popover fixed inset-x-3 bottom-3 z-[var(--z-modal)] max-h-[85dvh] overflow-y-auto rounded-[24px] p-5 text-ink focus:outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(92vw,560px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="font-display text-lg font-extrabold text-ink">
              {pp.whyRankingTitle}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={pp.closeDrawer}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-4 flex flex-col gap-3 text-sm">
            <div className="rounded-[16px] border border-ink/12 bg-blue-soft/45 p-3.5">
              <p className="eyebrow">{pp.whyRankingFormulaLabel}</p>
              <p className="mt-1 font-mono text-xs font-bold text-ink">
                {output.rankingFormula}
              </p>
            </div>

            <div className="rounded-[16px] border border-ink/12 bg-white p-3.5">
              <p className="eyebrow">{pp.whyRankingLambdaLabel}</p>
              <p className="mt-1 text-sm font-bold text-ink">
                {pp.riskPrefOptions[output.riskPreference]} → λ = {lambda}
              </p>
            </div>

            <div className="rounded-[16px] border border-ink/12 bg-white p-3.5">
              <p className="eyebrow">{pp.whyRankingWeightsLabel}</p>
              <ul className="mt-1.5 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
                {(Object.keys(weights) as ReadonlyArray<keyof typeof weights>).map(
                  (key) => (
                    <li key={key} className="flex justify-between gap-2">
                      <span className="text-ink-muted">
                        {pp.riskCategories[key]}
                      </span>
                      <span className="font-bold tabular-nums text-ink">
                        {(weights[key] * 100).toFixed(0)}%
                      </span>
                    </li>
                  )
                )}
              </ul>
            </div>

            <div className="rounded-[16px] border border-ink/12 bg-white p-3.5 text-xs">
              <p className="font-bold text-ink">{pp.whyRankingBacktestNote}</p>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-ink-muted">
                {output.assumptions.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function HowRiskDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const pp = t.plannerPage;
  const weights = PLANNER_CONFIG.categoryWeights.weights;

  const rows: ReadonlyArray<{
    title: string;
    weightPct: number;
    detail: string;
  }> = [
    {
      title: pp.riskCategories.price,
      weightPct: weights.price * 100,
      detail: `CV (${PLANNER_CONFIG.priceRisk.cvLow * 100}%–${PLANNER_CONFIG.priceRisk.cvHigh * 100}%) [weight ${PLANNER_CONFIG.priceRisk.cvWeight}] + month-on-month drops >= ${PLANNER_CONFIG.priceRisk.largeDropPct * 100}% [weight ${PLANNER_CONFIG.priceRisk.dropFreqWeight}]; < ${PLANNER_CONFIG.priceRisk.minMonthsForConfidentScore} months marked low confidence.`,
    },
    {
      title: pp.riskCategories.weatherClimate,
      weightPct: weights.weatherClimate * 100,
      detail: `Crop waterNeed × user water setting (e.g. high/rainfed = ${PLANNER_CONFIG.weatherRisk.matrix.high.rainfed}, low/irrigated = ${PLANNER_CONFIG.weatherRisk.matrix.low.irrigated}) + optional rainDependence.`,
    },
    {
      title: pp.riskCategories.pestDisease,
      weightPct: weights.pestDisease * 100,
      detail: `Qualitative catalogue pressure (${PLANNER_CONFIG.pestRisk.levels.low} low / ${PLANNER_CONFIG.pestRisk.levels.medium} medium / ${PLANNER_CONFIG.pestRisk.levels.high} high); excluded when not populated.`,
    },
    {
      title: pp.riskCategories.inputCost,
      weightPct: weights.inputCost * 100,
      detail: `User cost-per-acre / expected mid revenue (${PLANNER_CONFIG.inputCostRisk.lowRatio * 100}%–${PLANNER_CONFIG.inputCostRisk.highRatio * 100}% mapped to ${PLANNER_CONFIG.inputCostRisk.minScore}–${PLANNER_CONFIG.inputCostRisk.maxScore}); excluded without inputs.`,
    },
    {
      title: pp.riskCategories.marketAccessStorage,
      weightPct: weights.marketAccessStorage * 100,
      detail: `30-day reporting mandis (5+ -> 18, 0 -> 85) + storable (${PLANNER_CONFIG.marketAccessStorageRisk.storableAdjustment}), perishable (+${PLANNER_CONFIG.marketAccessStorageRisk.perishablePenalty}), or unknown (+${PLANNER_CONFIG.marketAccessStorageRisk.unknownStorabilityPenalty}).`,
    },
  ];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[55] bg-ink/25 backdrop-blur-xs" />
        <Dialog.Content
          data-testid="how-risk-drawer"
          className="glass-popover fixed inset-x-3 bottom-3 z-[var(--z-modal)] max-h-[85dvh] overflow-y-auto rounded-[24px] p-5 text-ink focus:outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(92vw,580px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="font-display text-lg font-extrabold text-ink">
              {pp.howRiskTitle}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={pp.closeDrawer}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </Dialog.Close>
          </div>

          <p className="mt-3 rounded-[14px] border border-ink/15 bg-blue-soft/60 px-3.5 py-2.5 text-xs font-bold text-ink">
            {pp.howRiskDisclaimer}
          </p>

          <div className="mt-3 flex flex-col gap-2.5 text-xs">
            {rows.map((r) => (
              <div
                key={r.title}
                className="rounded-[16px] border border-ink/12 bg-white p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink">{r.title}</span>
                  <span className="rounded-full border border-ink/12 bg-blue-soft px-2 py-0.5 font-bold tabular-nums text-ink">
                    {r.weightPct.toFixed(0)}%
                  </span>
                </div>
                <p className="mt-1 text-ink-muted">{r.detail}</p>
              </div>
            ))}
            <p className="text-[11px] text-ink-muted">
              Bands: Low 0–{PLANNER_CONFIG.riskBands.lowMax} · Medium{" "}
              {PLANNER_CONFIG.riskBands.lowMax + 1}–{PLANNER_CONFIG.riskBands.mediumMax} · High{" "}
              {PLANNER_CONFIG.riskBands.mediumMax + 1}–100. Low coverage &lt;{" "}
              {PLANNER_CONFIG.lowCoverageThreshold.value * 100}% flagged indicative only.
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
