"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { WeatherHourlyRain } from "@/lib/types";

const subscribeNoop = () => () => {};

interface TooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: WeatherHourlyRain }>;
  probLabel: string;
  mmLabel: string;
}

function HourlyRainTooltip({
  active,
  payload,
  probLabel,
  mmLabel,
}: TooltipProps) {
  const pt = payload?.[0]?.payload;
  if (!active || !pt) return null;
  return (
    <div className="glass-ink rounded-[16px] px-3 py-2 text-xs text-white shadow-md">
      <p className="font-semibold text-white">{pt.hourLabel}</p>
      <p className="mt-0.5 tabular-nums">
        {probLabel}: {pt.rainProbPct}%
      </p>
      <p className="tabular-nums text-white/85">
        {pt.rainMm} {mmLabel}
      </p>
    </div>
  );
}

export interface HourlyRainChartProps {
  data: ReadonlyArray<WeatherHourlyRain>;
  probLabel: string;
  mmLabel: string;
}

export function HourlyRainChart({
  data,
  probLabel,
  mmLabel,
}: HourlyRainChartProps) {
  const prefersReduced = useReducedMotion();
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  if (!mounted || data.length === 0) {
    return (
      <div className="h-[190px] w-full rounded-2xl border border-ink/12 bg-blue-soft/30" />
    );
  }

  return (
    <div className="h-[190px] w-full">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={[...data]}
          margin={{ top: 10, right: 12, left: -12, bottom: 2 }}
        >
          <CartesianGrid
            stroke="rgba(8, 9, 11, 0.09)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="hourLabel"
            tick={{ fill: "#08090B", fontSize: 11 }}
            axisLine={{ stroke: "#08090B", strokeWidth: 1 }}
            tickLine={{ stroke: "#08090B" }}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: "#08090B", fontSize: 11 }}
            axisLine={{ stroke: "#08090B", strokeWidth: 1 }}
            tickLine={{ stroke: "#08090B" }}
            tickFormatter={(v: number) => `${v}%`}
          />
          <Tooltip
            content={
              <HourlyRainTooltip probLabel={probLabel} mmLabel={mmLabel} />
            }
          />
          <Bar
            dataKey="rainProbPct"
            fill="#A8C9C8"
            stroke="#08090B"
            strokeWidth={1}
            radius={[6, 6, 0, 0]}
            isAnimationActive={!prefersReduced}
            animationDuration={500}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
