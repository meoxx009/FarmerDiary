"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CloudRain,
  CloudSun,
  Droplets,
  Flame,
  Sun,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { HomeDashboardData } from "@/hooks/use-home-dashboard";
import type { TranslationDictionary } from "@/i18n/types";
import type { WeatherDay } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DemoDataChip, Glass, LastUpdated } from "@/components/ui";

const CONDITION_ICONS: Record<WeatherDay["condition"], LucideIcon> = {
  clear: Sun,
  partly_cloudy: CloudSun,
  rain: CloudRain,
  heat: Flame,
  wind: Wind,
};

function isNum(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

export function WeatherStrip({
  data,
  t,
}: {
  data: HomeDashboardData;
  t: TranslationDictionary;
}) {
  const w = t.homeDashboard.weatherTile;
  const conditions = t.weatherPage.conditions;
  const days = data.weather?.days.slice(0, 3) ?? [];
  const today = days[0];
  const dayLabels = [w.today, w.tomorrow, w.dayAfter];

  const TodayIcon = today ? (CONDITION_ICONS[today.condition] ?? Sun) : Sun;
  const hasHigh = today && isNum(today.tempMaxC);
  const hasLow = today && isNum(today.tempMinC);
  const hasRainProb = today && isNum(today.rainProbPct);
  const hasHumidity = today && isNum(today.humidityPct);
  const hasWind = today && isNum(today.windKmh);

  return (
    <Glass
      variant="frost"
      data-testid="home-weather-strip"
      className="flex h-full min-h-[236px] flex-col gap-5 p-5 sm:p-6 lg:col-span-6"
    >
      {/* Existing Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow">{w.eyebrow}</p>
        <div className="flex items-center gap-2">
          {data.weather?.demo && (
            <DemoDataChip label={t.foundation.demoChip} />
          )}
          <Link
            href="/weather"
            className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <span>{w.viewAll}</span>
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>
      </div>

      {/* 2-Column Body: Today Summary (Left ~40%) + Next 3 Days (Right ~60%) */}
      {today && (
        <div className="flex flex-1 flex-col justify-center gap-4 md:flex-row md:items-center">
          {/* LEFT: Today Summary (~38%) */}
          <div className="flex flex-col justify-center gap-3 md:w-[38%] md:shrink-0 md:border-r md:border-ink/10 md:pr-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-ink/12 bg-blue-soft">
                <TodayIcon className="h-6 w-6 text-ink" strokeWidth={1.6} aria-hidden="true" />
              </span>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {hasHigh && (
                    <p
                      data-testid="weather-strip-today-temp"
                      className="font-display text-3xl leading-none font-extrabold tabular-nums text-ink"
                    >
                      {today.tempMaxC}°C
                    </p>
                  )}
                  {today.riskFlag && (
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0 text-warn"
                      strokeWidth={1.5}
                      aria-label={today.riskFlag}
                    />
                  )}
                </div>
                <p className="mt-1 text-sm font-semibold text-ink-muted">
                  {conditions[today.condition]}
                </p>
              </div>
            </div>

            {/* Compact High / Low + Rain probability line */}
            {(hasHigh || hasLow || hasRainProb) && (
              <p className="text-xs font-medium tabular-nums text-ink-muted">
                {[
                  hasHigh ? `${w.highShort} ${today.tempMaxC}°` : null,
                  hasLow ? `${w.lowShort} ${today.tempMinC}°` : null,
                  hasRainProb ? `${today.rainProbPct}% ${w.rainUnit}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}

            {/* Available metric chips (hidden if missing, zero fake metrics) */}
            {(hasHumidity || hasWind) && (
              <div className="flex flex-wrap gap-2">
                {hasHumidity && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink/12 bg-white/80 px-2.5 py-1 text-xs font-medium tabular-nums text-ink">
                    <Droplets className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {w.humidityShort}: {today.humidityPct}%
                    </span>
                  </span>
                )}
                {hasWind && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink/12 bg-white/80 px-2.5 py-1 text-xs font-medium tabular-nums text-ink">
                    <Wind className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {w.windShort}: {today.windKmh} km/h
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* RIGHT: Next 3 Days Row (~62%) */}
          <div className="grid flex-1 grid-cols-3 gap-2">
            {days.map((day, idx) => {
              const Icon = CONDITION_ICONS[day.condition] ?? Sun;
              const isTodayTile = idx === 0;
              return (
                <div
                  key={day.date}
                  data-testid={`weather-strip-day-${idx}`}
                  className={cn(
                    "flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border px-2.5 py-3 sm:px-3",
                    isTodayTile
                      ? "border-ink/20 bg-blue-soft/65"
                      : "border-ink/12 bg-white/75"
                  )}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span
                      className={cn(
                        "text-[11px] leading-tight font-semibold sm:text-xs",
                        isTodayTile ? "text-ink" : "text-ink-muted"
                      )}
                    >
                      {dayLabels[idx] ?? day.date}
                    </span>
                    {day.riskFlag && (
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn"
                        strokeWidth={1.5}
                        aria-label={day.riskFlag}
                      />
                    )}
                  </div>

                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/12",
                      isTodayTile ? "bg-white/85" : "bg-blue-soft/75"
                    )}
                  >
                    <Icon className="h-4 w-4 text-ink" strokeWidth={1.5} aria-hidden="true" />
                  </span>

                  <div>
                    {(isNum(day.tempMaxC) || isNum(day.tempMinC)) && (
                      <p className="font-display text-[13px] font-extrabold whitespace-nowrap tabular-nums text-ink xl:text-sm">
                        {isNum(day.tempMaxC) ? `${day.tempMaxC}°` : ""}
                        {isNum(day.tempMaxC) && isNum(day.tempMinC) ? " / " : ""}
                        {isNum(day.tempMinC) ? `${day.tempMinC}°` : ""}
                      </p>
                    )}
                    {isNum(day.rainProbPct) && (
                      <p className="mt-0.5 text-[11px] whitespace-nowrap tabular-nums text-ink-muted">
                        {day.rainProbPct}% {w.rainUnit}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {data.weather && !data.weather.demo && (
        <LastUpdated
          timestamp={new Date(data.weather.fetchedAt).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            dateStyle: "medium",
            timeStyle: "short",
          })}
          source={data.weather.source}
          prefix={t.foundation.lastUpdatedPrefix}
        />
      )}
    </Glass>
  );
}
