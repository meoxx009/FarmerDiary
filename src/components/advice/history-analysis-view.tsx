"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { CalendarRange } from "lucide-react";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import { analyzePriceHistory } from "@/lib/engine";
import type { PriceSeries } from "@/lib/types";
import { Shimmer } from "@/components/motion";
import {
  ConfidenceBadge,
  DemoDataChip,
  EmptyState,
  Glass,
  LastUpdated,
} from "@/components/ui";

const MandiHistoryChart = dynamic(
  () =>
    import("@/components/prices/mandi-history-chart").then(
      (m) => m.MandiHistoryChart
    ),
  {
    ssr: false,
    loading: () => <Shimmer rounded="card" className="h-[260px] w-full" />,
  }
);

function formatMonthLabel(monthKey: string, locale: Locale): string {
  const parts = monthKey.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isInteger(y) || !Number.isInteger(m)) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString(locale === "hi" ? "hi-IN" : "en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export interface HistoryAnalysisViewProps {
  t: TranslationDictionary;
  locale: Locale;
  series: PriceSeries | null;
}

export function HistoryAnalysisView({
  t,
  locale,
  series,
}: HistoryAnalysisViewProps) {
  const a = t.advicePage;
  const gm = t.pricesPage.govt;

  const analysis = React.useMemo(() => analyzePriceHistory(series), [series]);

  if (!series || analysis.validCount === 0) {
    return (
      <Glass variant="frost" className="p-6">
        <EmptyState icon={CalendarRange} message={a.noDataText} />
      </Glass>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Factual summary cards from historical records */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Glass variant="blue" className="p-4 sm:p-5">
          <p className="eyebrow">{a.historyPriceRangeLabel}</p>
          <p className="mt-2 font-display text-xl font-extrabold tabular-nums text-ink">
            ₹{analysis.observedLow?.toLocaleString("en-IN")} – ₹
            {analysis.observedHigh?.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {a.historyDataCountLabel}: {analysis.validCount} / {analysis.gapCount}
          </p>
        </Glass>

        <Glass variant="frost" className="p-4 sm:p-5">
          <p className="eyebrow">{a.historyHighMonthLabel}</p>
          <p className="mt-2 font-display text-lg font-extrabold text-ink">
            {analysis.seasonalHighMonth
              ? formatMonthLabel(analysis.seasonalHighMonth.monthKey, locale)
              : "—"}
          </p>
          {analysis.seasonalHighMonth && (
            <p className="mt-1 text-xs font-semibold tabular-nums text-ink-muted">
              ₹{analysis.seasonalHighMonth.avgModal.toLocaleString("en-IN")}/qtl
            </p>
          )}
        </Glass>

        <Glass variant="frost" className="p-4 sm:p-5">
          <p className="eyebrow">{a.historyLowMonthLabel}</p>
          <p className="mt-2 font-display text-lg font-extrabold text-ink">
            {analysis.seasonalLowMonth
              ? formatMonthLabel(analysis.seasonalLowMonth.monthKey, locale)
              : "—"}
          </p>
          {analysis.seasonalLowMonth && (
            <p className="mt-1 text-xs font-semibold tabular-nums text-ink-muted">
              ₹{analysis.seasonalLowMonth.avgModal.toLocaleString("en-IN")}/qtl
            </p>
          )}
        </Glass>

        <Glass variant="frost" className="p-4 sm:p-5">
          <p className="eyebrow">{a.historyVolatilityLabel}</p>
          <div className="mt-2 flex items-center gap-2">
            <ConfidenceBadge
              level={analysis.volatilityLabel}
              label={a.volatilityLevels[analysis.volatilityLabel]}
            />
          </div>
          <p className="mt-1.5 text-xs tabular-nums text-ink-muted">
            CV: {analysis.cvPct}%
          </p>
        </Glass>
      </div>

      {/* History chart with visible gaps */}
      <Glass variant="frost" className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              {a.historyTitle}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">{series.source}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {series.demo && <DemoDataChip label={t.foundation.demoChip} />}
            <LastUpdated
              prefix={t.foundation.lastUpdatedPrefix}
              timestamp={series.fetchedAt}
            />
          </div>
        </div>

        <div className="mt-4">
          <MandiHistoryChart
            points={series.points}
            tooltipLabels={{
              min: gm.tooltipMin,
              modal: gm.tooltipModal,
              max: gm.tooltipMax,
            }}
          />
        </div>

        <div className="mt-3 flex flex-col gap-1 border-t border-ink/10 pt-3 text-xs text-ink-muted">
          <p>{a.historyGapsNote}</p>
          <p className="font-medium text-ink">{a.historyNoPromise}</p>
        </div>
      </Glass>
    </div>
  );
}
