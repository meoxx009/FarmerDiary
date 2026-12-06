"use client";

import * as React from "react";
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
import { Shimmer } from "@/components/motion";
import { cn } from "@/lib/utils";

export interface PriceChartPoint {
  label: string;
  price: number;
  rangeMin: number;
  rangeMax: number;
}

interface InternalChartPoint extends PriceChartPoint {
  range: [number, number];
}

interface TooltipPayloadEntry {
  payload?: InternalChartPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadEntry>;
  currencyPrefix: string;
  rangeLabel: string;
}

function ChartTooltip({
  active,
  payload,
  currencyPrefix,
  rangeLabel,
}: CustomTooltipProps) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  return (
    <div className="glass-frost rounded-[16px] border border-ink/15 px-3.5 py-2.5 text-xs text-ink shadow-md">
      <p className="font-semibold text-ink">{item.label}</p>
      <p className="mt-0.5 font-display text-base font-extrabold tabular-nums text-ink">
        {currencyPrefix}
        {item.price.toLocaleString("en-IN")}
      </p>
      <p className="text-ink-muted tabular-nums">
        {rangeLabel}: {currencyPrefix}
        {item.rangeMin.toLocaleString("en-IN")} – {currencyPrefix}
        {item.rangeMax.toLocaleString("en-IN")}
      </p>
    </div>
  );
}

export interface PriceLineChartProps {
  data: ReadonlyArray<PriceChartPoint>;
  height?: number;
  currencyPrefix?: string;
  rangeLabel?: string;
  className?: string;
}

const emptySubscribe = () => () => {};

export function PriceLineChart({
  data,
  height = 240,
  currencyPrefix = "₹",
  rangeLabel = "Range",
  className,
}: PriceLineChartProps) {
  const prefersReduced = useReducedMotion();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const chartData = React.useMemo<InternalChartPoint[]>(
    () =>
      data.map((point) => ({
        ...point,
        range: [point.rangeMin, point.rangeMax],
      })),
    [data]
  );

  const lastIndex = chartData.length - 1;

  if (!mounted) {
    return <Shimmer rounded="card" style={{ height }} className={cn("w-full", className)} />;
  }

  return (
    <div style={{ height }} className={cn("w-full", className)}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <ComposedChart
          data={chartData}
          margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
        >
          <CartesianGrid
            stroke="rgba(8, 9, 11, 0.1)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            stroke="rgba(8, 9, 11, 0.25)"
            tick={{ fill: "#08090B", fontSize: 12 }}
            tickLine={false}
          />
          <YAxis
            stroke="rgba(8, 9, 11, 0.25)"
            tick={{ fill: "#08090B", fontSize: 12 }}
            tickLine={false}
            width={56}
            domain={["auto", "auto"]}
            tickFormatter={(val: number) => `${currencyPrefix}${val}`}
          />
          <Tooltip
            content={
              <ChartTooltip
                currencyPrefix={currencyPrefix}
                rangeLabel={rangeLabel}
              />
            }
          />
          <Area
            type="monotone"
            dataKey="range"
            fill="#D9E8E7"
            fillOpacity={0.85}
            stroke="none"
            isAnimationActive={!prefersReduced}
            animationDuration={850}
          />
          <Line
            type="monotone"
            dataKey="price"
            stroke="#A8C9C8"
            strokeWidth={3}
            isAnimationActive={!prefersReduced}
            animationDuration={950}
            activeDot={{
              r: 6,
              fill: "#CDF22B",
              stroke: "#08090B",
              strokeWidth: 1.5,
            }}
            dot={(dotProps) => {
              const cx = dotProps.cx;
              const cy = dotProps.cy;
              const index = dotProps.index;
              if (typeof cx !== "number" || typeof cy !== "number") {
                return <g key={`empty-${String(index)}`} />;
              }
              if (index === lastIndex) {
                return (
                  <circle
                    key={`latest-${index}`}
                    cx={cx}
                    cy={cy}
                    r={6}
                    fill="#CDF22B"
                    stroke="#08090B"
                    strokeWidth={1.75}
                  />
                );
              }
              return (
                <circle
                  key={`pt-${index}`}
                  cx={cx}
                  cy={cy}
                  r={3}
                  fill="#A8C9C8"
                  stroke="#08090B"
                  strokeWidth={1}
                />
              );
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
