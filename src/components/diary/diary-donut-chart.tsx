"use client";

import * as React from "react";
import { PieChart as PieChartIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { TranslationDictionary } from "@/i18n/types";
import type { CategoryTotalShare } from "@/lib/engine";
import type { DiaryCategory } from "@/lib/types";
import { EmptyState } from "@/components/ui";

const subscribeNoop = () => () => {};

/** Palette-only blue tints + white fill for category donut (no new colours). */
const CATEGORY_FILL: Record<DiaryCategory, string> = {
  cultivation: "#A8C9C8",
  sowing: "#D9E8E7",
  harvesting: "#FFFFFF",
  fertilizer: "rgba(168, 201, 200, 0.62)",
  other: "rgba(217, 232, 231, 0.52)",
};

interface DonutDatum {
  category: DiaryCategory;
  name: string;
  value: number;
  percentage: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: DonutDatum }>;
}

function DonutTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="glass-ink px-3 py-1.5 text-xs shadow-sm">
      <p className="font-semibold text-white">{item.name}</p>
      <p className="tabular-nums text-white/85">
        ₹{Math.round(item.value).toLocaleString("en-IN")} ({item.percentage}%)
      </p>
    </div>
  );
}

export interface DiaryDonutChartProps {
  shares: ReadonlyArray<CategoryTotalShare>;
  categories: TranslationDictionary["diaryPage"]["categories"];
  emptyLabel: string;
}

export function DiaryDonutChart({
  shares,
  categories,
  emptyLabel,
}: DiaryDonutChartProps) {
  const prefersReduced = useReducedMotion();
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const nonZeroData: DonutDatum[] = React.useMemo(
    () =>
      shares
        .filter((s) => s.amount > 0)
        .map((s) => ({
          category: s.category,
          name: categories[s.category],
          value: s.amount,
          percentage: s.percentage,
        })),
    [shares, categories]
  );

  if (nonZeroData.length === 0) {
    return (
      <EmptyState
        icon={PieChartIcon}
        message={emptyLabel}
        className="min-h-[200px] border border-dashed border-ink/15 bg-white/40"
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="h-[190px] w-full max-w-[210px] shrink-0">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={nonZeroData}
                dataKey="value"
                nameKey="name"
                innerRadius={48}
                outerRadius={78}
                paddingAngle={2}
                stroke="#08090B"
                strokeWidth={1.5}
                isAnimationActive={!prefersReduced}
                animationDuration={550}
              >
                {nonZeroData.map((entry) => (
                  <Cell
                    key={entry.category}
                    fill={CATEGORY_FILL[entry.category]}
                  />
                ))}
              </Pie>
              <Tooltip content={<DonutTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-full border border-ink/12 bg-blue-soft/30" />
        )}
      </div>

      <ul className="grid w-full flex-1 grid-cols-1 gap-2 text-sm">
        {shares.map((share) => (
          <li
            key={share.category}
            className="flex items-center justify-between gap-2 rounded-xl border border-ink/10 bg-white/60 px-3 py-2"
          >
            <span className="flex items-center gap-2 font-medium text-ink">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-ink"
                style={{ background: CATEGORY_FILL[share.category] }}
              />
              <span>{categories[share.category]}</span>
            </span>
            <span className="font-semibold tabular-nums text-ink">
              ₹{Math.round(share.amount).toLocaleString("en-IN")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
