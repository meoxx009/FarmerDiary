"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import type { PlannerCropResult } from "@/lib/engine";
import { formatInr } from "@/lib/format";
import { ConfidenceBadge, Glass, SegmentedControl } from "@/components/ui";

type CompareSort = "rank" | "potential" | "risk";

export function PlannerCompareTable({
  crops,
}: {
  crops: ReadonlyArray<PlannerCropResult>;
}) {
  const { locale, t } = useI18n();
  const pp = t.plannerPage;
  const [sortBy, setSortBy] = React.useState<CompareSort>("rank");

  const sorted = React.useMemo(() => {
    const copy = [...crops];
    if (sortBy === "rank") {
      copy.sort((a, b) => a.rank - b.rank);
    } else if (sortBy === "potential") {
      copy.sort((a, b) => b.potentialIndex - a.potentialIndex);
    } else {
      copy.sort((a, b) => (a.risk.overall ?? 999) - (b.risk.overall ?? 999));
    }
    return copy;
  }, [crops, sortBy]);

  return (
    <Glass variant="frost" className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-extrabold text-ink">
          {pp.compareTitle}
        </h3>
        <SegmentedControl<CompareSort>
          layoutId="planner-compare-sort"
          ariaLabel={pp.sortLabel}
          value={sortBy}
          onChange={setSortBy}
          options={[
            { value: "rank", label: pp.sortByRank },
            { value: "potential", label: pp.sortByPotential },
            { value: "risk", label: pp.sortByRisk },
          ]}
        />
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-ink/15 text-xs font-bold tracking-wide uppercase text-ink-muted">
              <th className="py-2.5 pr-3">{pp.colRank}</th>
              <th className="py-2.5 pr-3">{pp.colCrop}</th>
              <th className="py-2.5 pr-3 tabular-nums">
                {pp.colPotential} ({pp.relativeLabel})
              </th>
              <th className="py-2.5 pr-3 tabular-nums">{pp.colRisk}</th>
              <th className="py-2.5 pr-3 tabular-nums">{pp.colProfitRange}</th>
              <th className="py-2.5">{pp.colConfidence}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((crop) => {
              const name = locale === "hi" ? crop.cropNameHi : crop.cropNameEn;
              const profitCell =
                crop.profit.status === "ready"
                  ? `${formatInr(crop.profit.perAcreRange.low, locale)} – ${formatInr(crop.profit.perAcreRange.high, locale)}`
                  : pp.riskNotEnoughData;

              return (
                <tr
                  key={crop.cropId}
                  className="border-b border-ink/8 last:border-b-0"
                >
                  <td className="py-3 pr-3 font-extrabold tabular-nums">
                    #{crop.rank}
                  </td>
                  <td className="py-3 pr-3 font-bold text-ink">{name}</td>
                  <td className="py-3 pr-3 font-bold tabular-nums text-ink">
                    {crop.potentialIndex.toFixed(0)}/100
                  </td>
                  <td className="py-3 pr-3 tabular-nums">
                    {crop.risk.overall !== null && crop.risk.band ? (
                      <span className="inline-flex items-center gap-1 font-semibold">
                        {crop.risk.band === "High" && (
                          <AlertTriangle className="h-3.5 w-3.5 text-warn" />
                        )}
                        {crop.risk.overall}/100 ({pp.riskBands[crop.risk.band]})
                      </span>
                    ) : (
                      pp.riskNotEnoughData
                    )}
                  </td>
                  <td className="py-3 pr-3 font-semibold tabular-nums text-ink">
                    {profitCell}
                  </td>
                  <td className="py-3">
                    <ConfidenceBadge
                      level={crop.market.confidence}
                      label={crop.market.confidence}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked cards */}
      <div className="flex flex-col gap-2.5 md:hidden">
        {sorted.map((crop) => {
          const name = locale === "hi" ? crop.cropNameHi : crop.cropNameEn;
          const profitCell =
            crop.profit.status === "ready"
              ? `${formatInr(crop.profit.perAcreRange.low, locale)} – ${formatInr(crop.profit.perAcreRange.high, locale)}`
              : pp.riskNotEnoughData;

          return (
            <div
              key={crop.cropId}
              className="flex flex-col gap-1.5 rounded-[18px] border border-ink/12 bg-white/80 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-extrabold text-ink">
                  #{crop.rank} {name}
                </span>
                <ConfidenceBadge
                  level={crop.market.confidence}
                  label={crop.market.confidence}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-2 text-ink-muted">
                <span className="tabular-nums">
                  {pp.colPotential}:{" "}
                  <strong className="text-ink">
                    {crop.potentialIndex.toFixed(0)}
                  </strong>
                </span>
                <span className="tabular-nums">
                  {pp.colRisk}:{" "}
                  <strong className="text-ink">
                    {crop.risk.overall !== null && crop.risk.band
                      ? `${crop.risk.overall} (${pp.riskBands[crop.risk.band]})`
                      : pp.riskNotEnoughData}
                  </strong>
                </span>
              </div>
              <p className="font-semibold tabular-nums text-ink">
                {pp.colProfitRange}: {profitCell}
              </p>
            </div>
          );
        })}
      </div>
    </Glass>
  );
}
