"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Shimmer } from "@/components/motion";

export interface ProfitChartBar {
  name: string;
  netPerQuintal: number;
  variant: "A" | "B";
}

interface TooltipPayloadItem {
  payload?: ProfitChartBar;
}

function InkBarTooltip({
  active,
  payload,
  unitLabel,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
  unitLabel: string;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  return (
    <div className="glass-ink rounded-[16px] px-3 py-2 text-xs text-white shadow-md">
      <p className="font-semibold text-white">{item.name}</p>
      <p className="mt-0.5 tabular-nums">
        ₹{Math.round(item.netPerQuintal).toLocaleString("en-IN")} {unitLabel}
      </p>
    </div>
  );
}

const emptySubscribe = () => () => {};

export function ProfitBarChart({
  data,
  unitLabel,
}: {
  data: ReadonlyArray<ProfitChartBar>;
  unitLabel: string;
}) {
  const prefersReduced = useReducedMotion();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted) {
    return <Shimmer rounded="card" className="h-[220px] w-full" />;
  }

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={[...data]}
          margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
        >
          <CartesianGrid
            stroke="rgba(8, 9, 11, 0.09)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="name"
            stroke="rgba(8, 9, 11, 0.25)"
            tick={{ fill: "#08090B", fontSize: 12 }}
            tickLine={false}
          />
          <YAxis
            stroke="rgba(8, 9, 11, 0.25)"
            tick={{ fill: "#08090B", fontSize: 11 }}
            tickLine={false}
            width={56}
            tickFormatter={(v: number) => `₹${v}`}
          />
          <Tooltip content={<InkBarTooltip unitLabel={unitLabel} />} />
          <Bar
            dataKey="netPerQuintal"
            radius={[16, 16, 4, 4]}
            maxBarSize={76}
            isAnimationActive={!prefersReduced}
            animationDuration={750}
          >
            {data.map((entry) => (
              <Cell
                key={entry.variant}
                fill={entry.variant === "A" ? "#A8C9C8" : "#FFFFFF"}
                stroke="#08090B"
                strokeWidth={entry.variant === "B" ? 1.5 : 1}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
