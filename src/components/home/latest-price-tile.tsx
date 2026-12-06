"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { HomeDashboardData } from "@/hooks/use-home-dashboard";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import { DemoDataChip, Glass, LastUpdated } from "@/components/ui";
import { CountUp } from "@/components/motion";

function buildSparklinePaths(values: ReadonlyArray<number>): {
  line: string;
  area: string;
  lastX: number;
  lastY: number;
} {
  if (values.length < 2) {
    return {
      line: "M 4 24 L 176 24",
      area: "M 4 24 L 176 24 L 176 46 L 4 46 Z",
      lastX: 176,
      lastY: 24,
    };
  }
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);
  const w = 172;
  const h = 34;

  const coords = values.map((v, idx) => {
    const x = 4 + (idx / (values.length - 1)) * w;
    const y = 6 + (1 - (v - minVal) / span) * h;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const line = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
    .join(" ");
  const last = coords[coords.length - 1] ?? { x: 176, y: 24 };
  const area = `${line} L ${last.x} 46 L 4 46 Z`;

  return { line, area, lastX: last.x, lastY: last.y };
}

export function LatestPriceTile({
  data,
  locale,
  t,
}: {
  data: HomeDashboardData;
  locale: Locale;
  t: TranslationDictionary;
}) {
  const p = t.homeDashboard.priceTile;
  const mandiName = locale === "hi" ? data.mandiNameHi : data.mandiNameEn;
  const cropName = locale === "hi" ? data.crop.nameHi : data.crop.nameEn;

  const sparkValues = data.sparklinePoints
    .map((pt) => pt.modal)
    .filter((v): v is number => v !== null);
  const spark = buildSparklinePaths(sparkValues);

  const formattedDate = new Date(data.latestPrice.fetchedAt).toLocaleString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  );

  return (
    <Glass
      variant="blue"
      className="flex h-full flex-col justify-between gap-4 p-5 sm:p-6 lg:col-span-5"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow">
            {p.eyebrow} · {mandiName}
          </p>
          {data.latestPrice.demo && (
            <DemoDataChip label={t.foundation.demoChip} />
          )}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-ink-muted">
              {cropName} ({data.latestPrice.variety})
            </p>
            <p className="key-number mt-1 text-ink">
              ₹<CountUp value={data.latestPrice.modal} from={data.latestPrice.modal} />
              <span className="ml-1.5 font-sans text-sm font-medium text-ink-muted">
                / qtl
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm font-medium text-ink">
          <span>
            {p.minLabel}: ₹{data.latestPrice.min.toLocaleString("en-IN")}
          </span>
          <span>
            {p.maxLabel}: ₹{data.latestPrice.max.toLocaleString("en-IN")}
          </span>
        </div>

        {/* Tiny Sparkline */}
        <svg
          viewBox="0 0 180 48"
          className="h-12 w-full overflow-visible"
          aria-hidden="true"
        >
          <path d={spark.area} fill="#FFFFFF" opacity="0.45" />
          <path
            d={spark.line}
            fill="none"
            stroke="#08090B"
            strokeOpacity="0.55"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx={spark.lastX}
            cy={spark.lastY}
            r="4.5"
            fill="#CDF22B"
            stroke="#08090B"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/12 pt-3">
        <LastUpdated
          timestamp={formattedDate}
          source={data.latestPrice.source}
          prefix={t.foundation.lastUpdatedPrefix}
        />

        <Link
          href="/prices"
          className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <span>{p.viewAll}</span>
          <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
        </Link>
      </div>
    </Glass>
  );
}
