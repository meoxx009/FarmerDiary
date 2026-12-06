"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { NumericRange } from "@/lib/engine";
import { Shimmer } from "@/components/motion";

const emptySubscribe = () => () => {};

interface MarketChartPoint {
  label: string;
  modal: number | null;
}

export interface CropMarketChartProps {
  points: ReadonlyArray<{ date: string; modal: number | null }>;
  expectedRange: NumericRange | null;
  legendText: string;
}

export function CropMarketChart({
  points,
  expectedRange,
  legendText,
}: CropMarketChartProps) {
  const prefersReduced = useReducedMotion();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // Thin dense daily series while keeping gaps intact
  const chartData = React.useMemo<MarketChartPoint[]>(() => {
    const recent = points.slice(-180);
    const step = recent.length > 90 ? 3 : 1;
    const sampled: MarketChartPoint[] = [];
    for (let i = 0; i < recent.length; i += step) {
      const pt = recent[i];
      if (!pt) continue;
      sampled.push({
        label: pt.date.slice(5),
        modal: pt.modal,
      });
    }
    return sampled;
  }, [points]);

  if (chartData.length === 0) return null;

  if (!mounted) {
    return <Shimmer rounded="card" className="h-[190px] w-full" />;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="h-[190px] w-full">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
          >
            <CartesianGrid
              stroke="rgba(8, 9, 11, 0.09)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{ fill: "#08090B", fontSize: 11 }}
              stroke="rgba(8, 9, 11, 0.25)"
              minTickGap={22}
            />
            <YAxis
              tick={{ fill: "#08090B", fontSize: 11 }}
              stroke="rgba(8, 9, 11, 0.25)"
              width={54}
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => `₹${v}`}
            />
            <Tooltip
              formatter={(value: unknown) =>
                typeof value === "number"
                  ? `₹${Math.round(value).toLocaleString("en-IN")}/qtl`
                  : "—"
              }
            />
            {expectedRange && (
              <ReferenceArea
                y1={expectedRange.low}
                y2={expectedRange.high}
                fill="#D9E8E7"
                fillOpacity={0.7}
                stroke="rgba(8, 9, 11, 0.2)"
                strokeDasharray="3 3"
              />
            )}
            <Line
              type="monotone"
              dataKey="modal"
              stroke="#08090B"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={!prefersReduced}
              animationDuration={800}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[11px] text-ink-muted">{legendText}</p>
    </div>
  );
}
