"use client";

import * as React from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import {
  rupeeAllocationSegments,
  type ValidBreakdown,
} from "@/lib/engine";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CountUp } from "@/components/motion/count-up";
import { Glass } from "@/components/ui";

export interface ProfitReceiptCardProps {
  cityKey: "A" | "B";
  cityTitle: string;
  cityName: string;
  mandiName: string;
  breakdown: ValidBreakdown;
  isWinner?: boolean;
}

const SEGMENT_FILL_CLASSES: Record<string, string> = {
  commission: "bg-blue/90",
  mandiFee: "bg-blue/65",
  shrinkage: "bg-blue-soft",
  transport: "bg-blue/50",
  loading: "bg-blue-soft/75",
  otherSelling: "bg-blue/35",
  seasonCost: "bg-blue/80",
  profit: "bg-lime",
};

export function ProfitReceiptCard({
  cityKey,
  cityTitle,
  cityName,
  mandiName,
  breakdown: bd,
  isWinner = false,
}: ProfitReceiptCardProps) {
  const { locale, t } = useI18n();
  const p = t.profitPage;
  const [seasonExpanded, setSeasonExpanded] = React.useState(false);

  const alloc = React.useMemo(() => rupeeAllocationSegments(bd), [bd]);
  const numLocale = locale === "hi" ? "hi-IN" : "en-IN";
  const formatPct = (val: number) =>
    `${new Intl.NumberFormat(numLocale, { maximumFractionDigits: 1 }).format(val)}%`;

  const segmentLabel = (key: string): string => {
    if (key === "seasonCost") return p.receiptSeasonCost;
    if (key === "profit") return p.receiptActualProfit;
    const lineKey = key as keyof typeof p.receiptLines;
    return p.receiptLines[lineKey] ?? key;
  };

  const profitHeading = bd.seasonCostEntered
    ? p.receiptActualProfit
    : p.receiptBeforeSeasonCost;

  return (
    <Glass
      variant="frost"
      diaryLines
      data-testid={`profit-receipt-${cityKey.toLowerCase()}`}
      className={cn(
        "flex flex-col justify-between gap-4 p-5 sm:p-6",
        isWinner && "border-ink/35"
      )}
    >
      <div>
        {/* Card header */}
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-ink/15 pb-3">
          <div>
            <p className="eyebrow">{cityTitle}</p>
            <h3 className="mt-0.5 font-display text-lg font-extrabold text-ink">
              {cityName} • {mandiName}
            </h3>
          </div>
          {isWinner && (
            <span className="inline-flex items-center rounded-full border border-ink/25 bg-lime px-3 py-1 text-xs font-bold text-ink">
              {p.higherProfitBadge}
            </span>
          )}
        </div>

        {/* Receipt ledger rows */}
        <div className="mt-4 flex flex-col gap-2.5 text-sm text-ink">
          {/* Sale value (gross) */}
          <div className="flex items-baseline gap-1.5 font-semibold">
            <span className="min-w-0">
              {p.receiptSaleValue} ({formatInr(bd.price)} × {bd.quantity}{" "}
              {p.quantityUnit})
            </span>
            <span className="receipt-leader hidden sm:block" aria-hidden="true" />
            <span className="ml-auto shrink-0 tabular-nums font-bold">
              {formatInr(bd.gross)}
            </span>
            <span className="w-11 shrink-0 text-right text-xs tabular-nums text-ink-muted">
              100%
            </span>
          </div>

          {/* Deduction lines */}
          {bd.lines.map((line) => (
            <div key={line.key} className="flex items-baseline gap-1.5">
              <span className="min-w-0 text-ink-muted">
                - {p.receiptLines[line.key]}
              </span>
              <span className="receipt-leader hidden sm:block" aria-hidden="true" />
              <span className="ml-auto shrink-0 tabular-nums font-medium">
                {formatInr(line.amount)}
              </span>
              <span className="w-11 shrink-0 text-right text-xs tabular-nums text-ink-muted">
                {formatPct(line.pctOfGross)}
              </span>
            </div>
          ))}

          {/* Net realisation divider */}
          <div className="mt-1 border-t border-ink/20 pt-2.5">
            <div className="flex items-baseline gap-1.5 font-bold">
              <span className="min-w-0">= {p.receiptNetRealisation}</span>
              <span className="receipt-leader hidden sm:block" aria-hidden="true" />
              <span
                data-testid={`receipt-net-realisation-${cityKey.toLowerCase()}`}
                className="ml-auto shrink-0 tabular-nums"
              >
                {formatInr(bd.netRealisation)}
              </span>
              <span className="w-11 shrink-0 text-right text-xs tabular-nums text-ink-muted">
                {formatPct(bd.netRealisationPctOfGross)}
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-ink-muted">
              ({formatInr(bd.netPerQuintal)} {p.netPerQtlLabel})
            </p>
          </div>

          {/* Season cost line (expandable) */}
          <div className="flex flex-col gap-1.5 pt-1">
            <div className="flex items-baseline gap-1.5">
              <button
                type="button"
                onClick={() => setSeasonExpanded((prev) => !prev)}
                className="inline-flex min-w-0 cursor-pointer flex-wrap items-center gap-1 text-left text-sm font-medium text-ink-muted hover:text-ink"
              >
                <span>- {p.receiptSeasonCost}</span>
                {bd.seasonCostByCategory && (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-ink/12 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-ink">
                    {seasonExpanded
                      ? p.receiptHideBreakdown
                      : p.receiptShowBreakdown}
                    {seasonExpanded ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </span>
                )}
              </button>
              <span className="receipt-leader hidden sm:block" aria-hidden="true" />
              <span className="ml-auto shrink-0 tabular-nums font-medium">
                {formatInr(bd.seasonCost)}
              </span>
              <span className="w-11 shrink-0 text-right text-xs tabular-nums text-ink-muted">
                {formatPct(bd.seasonCostPctOfGross)}
              </span>
            </div>

            {seasonExpanded && bd.seasonCostByCategory && (
              <div className="ml-4 flex flex-col gap-1 rounded-[14px] border border-ink/10 bg-white/60 px-3 py-2 text-xs text-ink-muted">
                {(
                  [
                    ["cultivation", p.cultivationLabel],
                    ["sowing", p.sowingLabel],
                    ["harvesting", p.harvestingLabel],
                    ["fertilizer", p.fertilizerLabel],
                    ["other", p.seasonOtherLabel],
                  ] as const
                ).map(([catKey, catLabel]) => (
                  <div
                    key={catKey}
                    className="flex items-center justify-between"
                  >
                    <span>{catLabel}</span>
                    <span className="tabular-nums font-medium text-ink">
                      {formatInr(bd.seasonCostByCategory?.[catKey] ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Final Profit */}
          <div className="mt-1 rounded-[18px] border border-ink/20 bg-white/75 p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-extrabold tracking-wide uppercase text-ink">
                = {profitHeading}
              </span>
              <div className="flex items-baseline gap-2">
                <span
                  data-testid={`receipt-profit-${cityKey.toLowerCase()}`}
                  className="font-display text-2xl font-extrabold tabular-nums text-ink"
                >
                  {bd.profit < 0 ? "-" : ""}₹
                  <CountUp
                    from={Math.abs(bd.profit)}
                    value={Math.abs(bd.profit)}
                    duration={0.35}
                    locale={numLocale}
                  />
                </span>
                <span
                  data-testid={`receipt-margin-${cityKey.toLowerCase()}`}
                  className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 text-xs font-bold tabular-nums text-ink"
                >
                  {formatPct(bd.profitMarginPct)} {p.receiptProfitMargin}
                </span>
              </div>
            </div>

            {bd.seasonCostEntered && bd.returnOnSeasonCostPct !== null && (
              <p className="mt-1.5 text-xs font-semibold text-ink-muted">
                {p.receiptReturnOnCost}:{" "}
                <span className="tabular-nums text-ink">
                  {formatPct(bd.returnOnSeasonCostPct)}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Stacked bar: Where each Rs 100 of sale went */}
      <div className="border-t border-ink/12 pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-ink">{p.rupee100BarTitle}</p>
          {alloc.hasLoss && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-warn">
              <AlertTriangle className="h-3.5 w-3.5 text-warn" strokeWidth={1.8} />
              {p.rupee100LossLabel} ({formatPct(alloc.lossPctOfGross)})
            </span>
          )}
        </div>

        <div
          role="img"
          aria-label={p.rupee100BarTitle}
          className="mt-2 flex h-5 w-full overflow-hidden rounded-full border border-ink/20 bg-white/80"
        >
          {alloc.segments.map((seg) => (
            <div
              key={seg.key}
              style={{ width: `${seg.barWidthPct}%` }}
              title={`${segmentLabel(seg.key)}: ${formatPct(seg.pctOfGross)}`}
              className={cn(
                "h-full border-r border-ink/20 last:border-r-0",
                SEGMENT_FILL_CLASSES[seg.key] ?? "bg-blue-soft"
              )}
            />
          ))}
        </div>

        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-muted">
          {alloc.segments.map((seg) => (
            <span key={seg.key} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn(
                  "h-2.5 w-2.5 rounded-full border border-ink/25",
                  SEGMENT_FILL_CLASSES[seg.key] ?? "bg-blue-soft"
                )}
              />
              <span>
                {segmentLabel(seg.key)}{" "}
                <strong className="font-semibold text-ink tabular-nums">
                  {formatPct(seg.pctOfGross)}
                </strong>
              </span>
            </span>
          ))}
        </div>

        <p className="mt-2 text-[11px] text-ink-muted">{p.receiptRoundedNote}</p>
      </div>
    </Glass>
  );
}
