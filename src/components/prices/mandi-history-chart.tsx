"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PriceSeriesPoint } from "@/lib/types";
import { Shimmer } from "@/components/motion";

interface TooltipPayloadItem {
  payload?: PriceSeriesPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
  labels: {
    min: string;
    modal: string;
    max: string;
  };
}

function InkGlassTooltip({ active, payload, labels }: CustomTooltipProps) {
  const pt = payload?.[0]?.payload;
  if (!active || !pt || pt.modal === null) return null;

  return (
    <div className="glass-ink rounded-[16px] px-3 py-2 text-xs text-white shadow-md">
      <p className="font-semibold text-white">{pt.date}</p>
      <p className="mt-0.5 tabular-nums">
        {labels.modal}: ₹{pt.modal.toLocaleString("en-IN")}
      </p>
      {pt.min !== null && pt.max !== null && (
        <p className="text-[11px] opacity-85 tabular-nums">
          {labels.min} ₹{pt.min.toLocaleString("en-IN")} • {labels.max} ₹
          {pt.max.toLocaleString("en-IN")}
        </p>
      )}
    </div>
  );
}

const emptySubscribe = () => () => {};

function formatShortMonth(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

export function MandiHistoryChart({
  points,
  tooltipLabels,
}: {
  points: ReadonlyArray<PriceSeriesPoint>;
  tooltipLabels: { min: string; modal: string; max: string };
}) {
  const prefersReduced = useReducedMotion();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // Find index of the latest non-null modal point for the lime marker
  let lastValidIndex = -1;
  for (let i = points.length - 1; i >= 0; i -= 1) {
    if (points[i]?.modal !== null) {
      lastValidIndex = i;
      break;
    }
  }

  if (!mounted) {
    return <Shimmer rounded="card" className="h-[260px] w-full" />;
  }

  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart
          data={[...points]}
          margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
        >
          <CartesianGrid
            stroke="rgba(8, 9, 11, 0.09)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            stroke="rgba(8, 9, 11, 0.25)"
            tick={{ fill: "#08090B", fontSize: 11 }}
            tickLine={false}
            minTickGap={28}
            tickFormatter={formatShortMonth}
          />
          <YAxis
            stroke="rgba(8, 9, 11, 0.25)"
            tick={{ fill: "#08090B", fontSize: 11 }}
            tickLine={false}
            width={54}
            domain={["auto", "auto"]}
            tickFormatter={(v: number) => `₹${v}`}
          />
          <Tooltip content={<InkGlassTooltip labels={tooltipLabels} />} />
          <Line
            type="monotone"
            dataKey="modal"
            stroke="#A8C9C8"
            strokeWidth={2.5}
            connectNulls={false}
            isAnimationActive={!prefersReduced}
            animationDuration={900}
            activeDot={{
              r: 6,
              fill: "#CDF22B",
              stroke: "#08090B",
              strokeWidth: 1.5,
            }}
            dot={(dotProps) => {
              const { cx, cy, index, value } = dotProps;
              if (
                typeof cx !== "number" ||
                typeof cy !== "number" ||
                value === null ||
                value === undefined
              ) {
                return <g key={`gap-${String(index)}`} />;
              }
              if (index === lastValidIndex) {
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
              return <g key={`pt-${index}`} />;
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
