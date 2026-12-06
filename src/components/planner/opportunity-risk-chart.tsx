"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";
import {
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { useI18n } from "@/i18n/i18n-context";
import type { PlannerCropResult } from "@/lib/engine";
import { formatInr } from "@/lib/format";
import { Shimmer } from "@/components/motion";
import { Glass } from "@/components/ui";

interface ScatterPoint {
  cropId: string;
  name: string;
  risk: number;
  potential: number;
  size: number;
  isTop: boolean;
  confidence: string;
  rangeText: string;
}

function BubbleTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ScatterPoint }>;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  return (
    <div className="glass-popover rounded-[16px] px-3.5 py-2.5 text-xs text-ink">
      <p className="font-display text-sm font-extrabold text-ink">
        {item.name}
      </p>
      <p className="mt-0.5 tabular-nums text-ink-muted">
        {item.rangeText} · {item.confidence}
      </p>
      <p className="mt-0.5 font-semibold tabular-nums text-ink">
        Potential {item.potential.toFixed(0)} · Risk {item.risk}
      </p>
    </div>
  );
}

const emptySubscribe = () => () => {};

export function OpportunityRiskChart({
  crops,
}: {
  crops: ReadonlyArray<PlannerCropResult>;
}) {
  const { locale, t } = useI18n();
  const pp = t.plannerPage;
  const prefersReduced = useReducedMotion();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const data = React.useMemo<ScatterPoint[]>(
    () =>
      crops.map((c) => {
        const name = locale === "hi" ? c.cropNameHi : c.cropNameEn;
        const rangeText = c.market.range
          ? `${formatInr(c.market.range.low, locale)}–${formatInr(c.market.range.high, locale)}/qtl`
          : pp.riskNotEnoughData;
        return {
          cropId: c.cropId,
          name,
          risk: c.risk.overall ?? 50,
          potential: c.potentialIndex,
          size: c.rank === 1 ? 340 : 220,
          isTop: c.rank === 1,
          confidence: c.market.confidence,
          rangeText,
        };
      }),
    [crops, locale, pp.riskNotEnoughData]
  );

  return (
    <Glass variant="frost" className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-extrabold text-ink">
          {pp.chartTitle}
        </h3>
        <span className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 text-[11px] font-bold text-ink">
          {pp.relativeLabel}
        </span>
      </div>

      {!mounted ? (
        <Shimmer rounded="card" className="h-[260px] w-full" />
      ) : (
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ScatterChart margin={{ top: 20, right: 24, bottom: 20, left: 0 }}>
              <CartesianGrid
                stroke="rgba(8, 9, 11, 0.1)"
                strokeDasharray="3 3"
              />
              <XAxis
                type="number"
                dataKey="risk"
                name={pp.chartXAxis}
                domain={[0, 100]}
                tick={{ fill: "#08090B", fontSize: 12 }}
                stroke="rgba(8, 9, 11, 0.25)"
              />
              <YAxis
                type="number"
                dataKey="potential"
                name={pp.chartYAxis}
                domain={[0, 100]}
                tick={{ fill: "#08090B", fontSize: 12 }}
                stroke="rgba(8, 9, 11, 0.25)"
                width={40}
              />
              <ZAxis type="number" dataKey="size" range={[180, 380]} />
              <Tooltip content={<BubbleTooltip />} />
              <Scatter
                data={data}
                isAnimationActive={!prefersReduced}
                animationDuration={750}
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.cropId}
                    fill={entry.isTop ? "#CDF22B" : "#A8C9C8"}
                    stroke="#08090B"
                    strokeWidth={entry.isTop ? 2 : 1.25}
                  />
                ))}
                <LabelList
                  dataKey="name"
                  position="top"
                  fill="#08090B"
                  fontSize={11}
                  fontWeight={700}
                />
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="flex flex-wrap justify-between gap-2 text-xs text-ink-muted">
        <span>X: {pp.chartXAxis}</span>
        <span>Y: {pp.chartYAxis}</span>
      </div>

      {/* Accessible text alternative table */}
      <details className="rounded-[16px] border border-ink/12 bg-white/60 px-4 py-2.5 text-xs">
        <summary className="cursor-pointer font-bold text-ink">
          {pp.chartTableToggle}
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-ink/12 font-bold text-ink-muted">
                <th className="py-1.5 pr-3">{pp.colCrop}</th>
                <th className="py-1.5 pr-3 tabular-nums">{pp.colRisk}</th>
                <th className="py-1.5 pr-3 tabular-nums">{pp.colPotential}</th>
                <th className="py-1.5">{pp.colConfidence}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((pt) => (
                <tr key={pt.cropId} className="border-b border-ink/8 last:border-b-0">
                  <td className="py-1.5 pr-3 font-semibold text-ink">
                    {pt.name}
                  </td>
                  <td className="py-1.5 pr-3 tabular-nums">{pt.risk}/100</td>
                  <td className="py-1.5 pr-3 tabular-nums">
                    {pt.potential.toFixed(0)}/100
                  </td>
                  <td className="py-1.5">{pt.confidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Glass>
  );
}
