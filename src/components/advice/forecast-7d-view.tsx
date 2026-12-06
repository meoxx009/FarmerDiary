"use client";

import * as React from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { useReducedMotion } from "motion/react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import type { ConfidenceLevel, Forecast } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ConfidenceBadge, EmptyState, Glass } from "@/components/ui";

const subscribeNoop = () => () => {};

interface ChartDayPoint {
  index: number;
  dayLabel: string;
  date: string;
  low: number;
  high: number;
  median: number;
  range: [number, number];
  isRecommended: boolean;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartDayPoint }>;
  rangeLabel: string;
}

function ForecastTooltip({ active, payload, rangeLabel }: CustomTooltipProps) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  return (
    <div className="glass-ink rounded-[16px] px-3 py-2 text-xs text-white shadow-md">
      <p className="font-semibold text-white">
        {item.dayLabel} · {item.date}
      </p>
      <p className="mt-0.5 font-display text-sm font-bold tabular-nums text-white">
        ₹{item.median.toLocaleString("en-IN")}
      </p>
      <p className="text-[11px] tabular-nums text-white/85">
        {rangeLabel}: ₹{item.low.toLocaleString("en-IN")}–₹
        {item.high.toLocaleString("en-IN")}
      </p>
    </div>
  );
}

interface CustomDotProps {
  cx?: number;
  cy?: number;
  payload?: ChartDayPoint;
}

function RecommendedLimeDot({ cx, cy, payload }: CustomDotProps) {
  if (typeof cx !== "number" || typeof cy !== "number" || !payload) {
    return null;
  }
  if (payload.isRecommended) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={6}
        fill="#CDF22B"
        stroke="#08090B"
        strokeWidth={2}
      />
    );
  }
  return (
    <circle
      cx={cx}
      cy={cy}
      r={3}
      fill="#A8C9C8"
      stroke="#08090B"
      strokeWidth={1}
    />
  );
}

export interface Forecast7dViewProps {
  t: TranslationDictionary;
  locale: Locale;
  forecast: Forecast;
  currentModal: number | null;
}

export function Forecast7dView({
  t,
  locale,
  forecast,
  currentModal,
}: Forecast7dViewProps) {
  const a = t.advicePage;
  const decLabels = t.homeDashboard.decision;
  const prefersReduced = useReducedMotion();
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const confidenceLabels: Record<ConfidenceLevel, string> = {
    High: decLabels.confidenceHigh,
    Medium: decLabels.confidenceMedium,
    Low: decLabels.confidenceLow,
  };

  const { points, recommendedIndex, scaleMin, scaleSpan } = React.useMemo(() => {
    const days = forecast.days.slice(0, 7);
    if (days.length === 0) {
      return {
        points: [] as ChartDayPoint[],
        recommendedIndex: -1,
        scaleMin: 0,
        scaleSpan: 1,
      };
    }

    let bestIdx = 0;
    let bestMedian = -1;
    let minVal = Number.POSITIVE_INFINITY;
    let maxVal = Number.NEGATIVE_INFINITY;

    const raw = days.map((day, idx) => {
      const median = Math.round((day.low + day.high) / 2);
      if (median > bestMedian) {
        bestMedian = median;
        bestIdx = idx;
      }
      if (day.low < minVal) minVal = day.low;
      if (day.high > maxVal) maxVal = day.high;

      const dt = new Date(`${day.date}T00:00:00Z`);
      const formattedDate = dt.toLocaleDateString(
        locale === "hi" ? "hi-IN" : "en-IN",
        { day: "2-digit", month: "short", timeZone: "UTC" }
      );

      return {
        index: idx,
        dayLabel: `${a.dayPrefix} ${idx + 1}`,
        date: formattedDate,
        low: Math.round(day.low),
        high: Math.round(day.high),
        median,
        range: [Math.round(day.low), Math.round(day.high)] as [number, number],
        isRecommended: false,
      };
    });

    const withRec = raw.map((pt, idx) => ({
      ...pt,
      isRecommended: idx === bestIdx,
    }));

    return {
      points: withRec,
      recommendedIndex: bestIdx,
      scaleMin: minVal,
      scaleSpan: Math.max(1, maxVal - minVal),
    };
  }, [forecast.days, locale, a.dayPrefix]);

  if (points.length === 0) {
    return (
      <Glass variant="frost" className="p-6">
        <EmptyState icon={Minus} message={forecast.reason || a.noDataText} />
      </Glass>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* 7-day band chart */}
      <Glass variant="frost" className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              {a.chart7dTitle}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">{forecast.reason}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border border-ink/25 bg-blue-soft" />
              <span>{a.chart7dBandLegend}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-blue" />
              <span>{a.chart7dMedianLegend}</span>
            </span>
          </div>
        </div>

        <div className="mt-4 h-[250px] w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart
                data={points}
                margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="rgba(8, 9, 11, 0.09)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="dayLabel"
                  tick={{ fill: "#08090B", fontSize: 12 }}
                  axisLine={{ stroke: "#08090B", strokeWidth: 1 }}
                  tickLine={{ stroke: "#08090B" }}
                />
                <YAxis
                  domain={["dataMin - 40", "dataMax + 40"]}
                  tick={{ fill: "#08090B", fontSize: 12 }}
                  axisLine={{ stroke: "#08090B", strokeWidth: 1 }}
                  tickLine={{ stroke: "#08090B" }}
                  width={56}
                  tickFormatter={(v: number) => `₹${v}`}
                />
                <Tooltip
                  content={<ForecastTooltip rangeLabel={a.rangeLabel} />}
                />
                <Area
                  type="monotone"
                  dataKey="range"
                  fill="#D9E8E7"
                  fillOpacity={0.75}
                  stroke="#A8C9C8"
                  strokeOpacity={0.5}
                  isAnimationActive={!prefersReduced}
                />
                <Line
                  type="monotone"
                  dataKey="median"
                  stroke="#A8C9C8"
                  strokeWidth={2.75}
                  dot={<RecommendedLimeDot />}
                  activeDot={{ r: 6, fill: "#CDF22B", stroke: "#08090B", strokeWidth: 1.5 }}
                  isAnimationActive={!prefersReduced}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full rounded-2xl border border-ink/12 bg-blue-soft/30" />
          )}
        </div>
      </Glass>

      {/* Day-by-day glass timeline with shared scale range bars */}
      <Glass variant="frost" className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ink">
            {a.timelineTitle}
          </h2>
          {recommendedIndex >= 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-lime px-3 py-1 text-xs font-bold text-ink">
              <span className="h-2 w-2 rounded-full bg-ink" aria-hidden="true" />
              <span>
                {a.recommendedDayTag}: {points[recommendedIndex]?.dayLabel}
              </span>
            </span>
          )}
        </div>

        <ul className="mt-4 flex flex-col gap-3">
          {points.map((pt, idx) => {
            const prevMedian =
              idx === 0
                ? (currentModal ?? pt.median)
                : points[idx - 1]?.median ?? pt.median;
            const delta = pt.median - prevMedian;
            const leftPct = Math.max(
              0,
              Math.min(100, ((pt.low - scaleMin) / scaleSpan) * 100)
            );
            const widthPct = Math.max(
              6,
              Math.min(100 - leftPct, ((pt.high - pt.low) / scaleSpan) * 100)
            );

            return (
              <li
                key={pt.dayLabel}
                className={cn(
                  "flex flex-col gap-2.5 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:gap-4",
                  pt.isRecommended
                    ? "border-ink/25 bg-blue-soft/45"
                    : "border-ink/12 bg-white/65"
                )}
              >
                <div className="flex min-w-[130px] items-center justify-between sm:justify-start sm:gap-2.5">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-sm font-bold text-ink">
                        {pt.dayLabel}
                      </span>
                      {pt.isRecommended && (
                        <span
                          aria-label={a.recommendedDayTag}
                          title={a.recommendedDayTag}
                          className="inline-block h-2.5 w-2.5 rounded-full bg-lime ring-1 ring-ink/50"
                        />
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">{pt.date}</p>
                  </div>

                  {/* Ink-only trend arrow */}
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-white text-ink"
                  >
                    {delta > 2 ? (
                      <TrendingUp className="h-4 w-4" strokeWidth={1.6} />
                    ) : delta < -2 ? (
                      <TrendingDown className="h-4 w-4" strokeWidth={1.6} />
                    ) : (
                      <Minus className="h-4 w-4" strokeWidth={1.6} />
                    )}
                  </span>
                </div>

                {/* Shared-scale range bar */}
                <div className="flex flex-1 flex-col gap-1">
                  <div className="relative h-3.5 w-full overflow-hidden rounded-full border border-ink/15 bg-blue-soft/45">
                    <div
                      className="absolute top-0 bottom-0 rounded-full border border-ink bg-blue"
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-ink">
                      ₹{pt.low.toLocaleString("en-IN")} – ₹
                      {pt.high.toLocaleString("en-IN")}
                    </span>
                    <span className="text-ink-muted">
                      ~₹{pt.median.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <ConfidenceBadge
                    level={forecast.confidence}
                    label={confidenceLabels[forecast.confidence]}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </Glass>
    </div>
  );
}
