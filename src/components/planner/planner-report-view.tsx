"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import type { PlannerOutput } from "@/lib/engine";
import { formatInr } from "@/lib/format";
import { formatDateForLocale } from "@/lib/season";
import { AIDisclaimer, Button, EmptyState, Glass } from "@/components/ui";
import { PLANNER_REPORT_SNAPSHOT_KEY } from "./planner-workspace";

interface ReportSnapshot {
  output: PlannerOutput;
  aiSummary?: { mode: "basic" | "live"; text: string } | null;
  districtName?: string;
}

const emptySubscribe = () => () => {};

export function PlannerReportView() {
  const { locale, t } = useI18n();
  const pp = t.plannerPage;
  const { today } = useToday();

  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const snapshot = React.useMemo<ReportSnapshot | null>(() => {
    if (!mounted || typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(PLANNER_REPORT_SNAPSHOT_KEY);
      return raw ? (JSON.parse(raw) as ReportSnapshot) : null;
    } catch {
      return null;
    }
  }, [mounted]);

  const loaded = mounted;

  const generatedDate = formatDateForLocale(today, locale, "full");

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      {/* Screen-only actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/planner"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/20 bg-white/80 px-4 py-2 text-sm font-semibold text-ink hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.6} />
          <span>{pp.reportBackBtn}</span>
        </Link>

        {snapshot && (
          <Button
            type="button"
            variant="primary"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" strokeWidth={1.6} />
            <span>{pp.reportPrintBtn}</span>
          </Button>
        )}
      </div>

      {!loaded ? (
        <Glass variant="frost" className="p-8 text-center text-sm text-ink-muted">
          ...
        </Glass>
      ) : !snapshot ? (
        <EmptyState
          icon={Printer}
          message={pp.reportNoSnapshot}
          action={
            <Link
              href="/planner"
              className="rounded-full border border-ink/20 bg-lime px-4 py-2 text-sm font-bold text-ink"
            >
              {pp.reportBackBtn}
            </Link>
          }
        />
      ) : (
        <Glass variant="frost" diaryLines className="flex flex-col gap-5 p-6 sm:p-8 print:border print:border-ink/20">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/15 pb-4">
            <div>
              <p className="eyebrow">{pp.eyebrow}</p>
              <h1 className="mt-1 font-display text-2xl font-extrabold text-ink">
                {pp.reportTitle}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">{pp.reportSubtitle}</p>
            </div>
            <p className="text-xs font-semibold text-ink-muted">
              {pp.reportGeneratedOn}: {generatedDate}
            </p>
          </div>

          {/* Planning inputs */}
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <p className="eyebrow">{pp.planningForLabel}</p>
              <p className="font-bold text-ink">
                {snapshot.output.planningSeasonLabel}
              </p>
            </div>
            <div>
              <p className="eyebrow">{pp.districtLabel}</p>
              <p className="font-bold text-ink">
                {snapshot.districtName ?? "—"}
              </p>
            </div>
            <div>
              <p className="eyebrow">{pp.areaLabel}</p>
              <p className="font-bold tabular-nums text-ink">
                {snapshot.output.areaAcres} acres
              </p>
            </div>
            <div>
              <p className="eyebrow">{pp.waterLabel}</p>
              <p className="font-bold text-ink">
                {pp.waterOptions[snapshot.output.water]}
              </p>
            </div>
          </div>

          {snapshot.aiSummary && (
            <div className="rounded-[16px] border border-ink/15 bg-blue-soft/45 p-4 text-sm text-ink">
              <p className="font-bold">{pp.aiSummaryTitle}</p>
              <p className="mt-1">{snapshot.aiSummary.text}</p>
            </div>
          )}

          {/* Comparison table */}
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-ink/20 font-bold text-ink-muted">
                <th className="py-2 pr-2">{pp.colRank}</th>
                <th className="py-2 pr-3">{pp.colCrop}</th>
                <th className="py-2 pr-3 tabular-nums">{pp.colPotential}</th>
                <th className="py-2 pr-3 tabular-nums">{pp.colRisk}</th>
                <th className="py-2 pr-3 tabular-nums">{pp.colProfitRange}</th>
                <th className="py-2">{pp.colConfidence}</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.output.crops.map((crop) => {
                const name = locale === "hi" ? crop.cropNameHi : crop.cropNameEn;
                const profitCell =
                  crop.profit.status === "ready"
                    ? `${formatInr(crop.profit.perAcreRange.low, locale)}–${formatInr(crop.profit.perAcreRange.high, locale)}`
                    : pp.riskNotEnoughData;
                return (
                  <tr
                    key={crop.cropId}
                    className="border-b border-ink/10 last:border-b-0"
                  >
                    <td className="py-2.5 pr-2 font-bold">#{crop.rank}</td>
                    <td className="py-2.5 pr-3 font-bold text-ink">{name}</td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {crop.potentialIndex.toFixed(0)}/100 ({pp.relativeLabel})
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {crop.risk.overall !== null && crop.risk.band
                        ? `${crop.risk.overall}/100 (${pp.riskBands[crop.risk.band]})`
                        : pp.riskNotEnoughData}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{profitCell}</td>
                    <td className="py-2.5">{crop.market.confidence}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <p className="text-xs font-semibold text-ink">{pp.kvkReminder}</p>
          <AIDisclaimer />
        </Glass>
      )}
    </div>
  );
}
