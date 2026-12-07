"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Calculator, CloudRain, TrendingUp } from "lucide-react";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import type { ChatToolCard } from "@/lib/ai/chat-tools";
import { ConfidenceBadge, DemoDataChip, LastUpdated } from "@/components/ui";

export interface ChatToolCardsProps {
  t: TranslationDictionary;
  locale: Locale;
  cards: ReadonlyArray<ChatToolCard>;
  onOpenLocation?: () => void;
}

export function ChatToolCards({
  t,
  locale,
  cards,
  onOpenLocation,
}: ChatToolCardsProps) {
  const c = t.chatPage;
  const dec = t.homeDashboard.decision;

  if (cards.length === 0) return null;

  const confidenceLabels = {
    High: dec.confidenceHigh,
    Medium: dec.confidenceMedium,
    Low: dec.confidenceLow,
  } as const;

  return (
    <div className="mt-3 flex flex-col gap-2.5">
      {cards.map((card, idx) => {
        if (card.kind === "price") {
          return (
            <div
              key={`price-${idx}`}
              className="rounded-2xl border border-ink/15 bg-white/85 p-3.5 text-ink"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-wider uppercase text-ink-muted">
                  {c.cardPriceLabel} • {card.crop} ({card.mandi})
                </span>
                {card.demo && <DemoDataChip label={t.foundation.demoChip} />}
              </div>
              <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-ink">
                ₹{card.modal.toLocaleString("en-IN")}{" "}
                <span className="text-xs font-medium text-ink-muted">
                  / quintal
                </span>
              </p>
              <p className="text-xs tabular-nums text-ink-muted">
                ₹{card.min.toLocaleString("en-IN")} – ₹
                {card.max.toLocaleString("en-IN")} • {card.source}
              </p>
              <div className="mt-1.5">
                <LastUpdated
                  prefix={t.foundation.lastUpdatedPrefix}
                  timestamp={card.fetchedAt}
                />
              </div>
            </div>
          );
        }

        if (card.kind === "mandis") {
          return (
            <div
              key={`mandis-${idx}`}
              className="rounded-2xl border border-ink/15 bg-white/85 p-3.5 text-ink"
            >
              <p className="text-[11px] font-bold tracking-wider uppercase text-ink-muted">
                {c.cardNearbyLabel} • {card.crop}
              </p>
              <ul className="mt-2 flex flex-col gap-1.5 text-xs">
                {card.items.map((item) => (
                  <li
                    key={item.mandi}
                    className="flex items-center justify-between gap-2 rounded-xl bg-blue-soft/45 px-2.5 py-1.5"
                  >
                    <span className="font-semibold capitalize text-ink">
                      {item.mandi}
                    </span>
                    <span className="font-bold tabular-nums text-ink">
                      ₹{item.modal.toLocaleString("en-IN")}/qtl
                    </span>
                  </li>
                ))}
              </ul>
              {card.items[0] && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-ink-muted">
                  <span>{card.items[0].source}</span>
                  {card.items[0].demo && (
                    <DemoDataChip label={t.foundation.demoChip} />
                  )}
                </div>
              )}
            </div>
          );
        }

        if (card.kind === "forecast") {
          return (
            <div
              key={`forecast-${idx}`}
              className="rounded-2xl border border-ink/15 bg-blue-soft/45 p-3.5 text-ink"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-ink-muted">
                  <TrendingUp className="h-3.5 w-3.5 text-ink" strokeWidth={1.6} />
                  <span>
                    {c.cardForecastLabel} ({card.crop})
                  </span>
                </span>
                <ConfidenceBadge
                  level={card.confidence}
                  label={confidenceLabels[card.confidence]}
                />
              </div>
              <p className="mt-1 font-display text-lg font-extrabold tabular-nums text-ink">
                ₹{card.low.toLocaleString("en-IN")} – ₹
                {card.high.toLocaleString("en-IN")}/qtl
              </p>
              <p className="mt-1 text-xs text-ink-muted">{card.reason}</p>
            </div>
          );
        }

        if (card.kind === "decision") {
          return (
            <div
              key={`decision-${idx}`}
              className="rounded-2xl border border-ink/15 bg-blue-soft/45 p-3.5 text-ink"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-wider uppercase text-ink-muted">
                  {c.cardDecisionLabel} • {card.outcome}
                </span>
                <ConfidenceBadge
                  level={card.confidence}
                  label={confidenceLabels[card.confidence]}
                />
              </div>
              <p className="mt-1 font-display text-lg font-extrabold tabular-nums text-ink">
                ₹{card.rangeLow.toLocaleString("en-IN")} – ₹
                {card.rangeHigh.toLocaleString("en-IN")}/qtl
              </p>
              <p className="mt-1 text-xs text-ink-muted">{card.reason}</p>
            </div>
          );
        }

        if (card.kind === "profit") {
          return (
            <div
              key={`profit-${idx}`}
              className="rounded-2xl border border-ink/15 bg-white/85 p-3.5 text-ink"
            >
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-ink-muted">
                <Calculator className="h-3.5 w-3.5 text-ink" strokeWidth={1.6} />
                <span>
                  {c.cardProfitLabel} • {card.crop}
                </span>
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-xs text-ink-muted">Net/qtl: </span>
                  <span className="font-bold tabular-nums">
                    ₹{card.netPerQuintal.toLocaleString("en-IN")}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-ink-muted">Total: </span>
                  <span className="font-bold tabular-nums">
                    ₹{card.totalProfit.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
          );
        }

        if (card.kind === "weather") {
          return (
            <div
              key={`weather-${idx}`}
              className="rounded-2xl border border-ink/15 bg-blue-soft/45 p-3.5 text-ink"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-ink-muted">
                  <CloudRain className="h-3.5 w-3.5 text-ink" strokeWidth={1.6} />
                  <span>
                    {c.cardWeatherLabel} • {card.locationLabel}
                  </span>
                </span>
                {card.demo && <DemoDataChip label={t.foundation.demoChip} />}
              </div>
              <p className="mt-1 font-display text-lg font-extrabold tabular-nums text-ink">
                {card.tempMinC}°–{card.tempMaxC}°C • {card.rainProbPct}% rain
              </p>
              <p className="text-xs text-ink-muted">
                {card.source} • {card.adviceTitle}
              </p>
              <div className="mt-1">
                <LastUpdated
                  prefix={t.foundation.lastUpdatedPrefix}
                  timestamp={card.fetchedAt}
                />
              </div>
            </div>
          );
        }

        if (card.kind === "diary") {
          return (
            <div
              key={`diary-${idx}`}
              className="rounded-2xl border border-ink/15 bg-white/85 p-3.5 text-ink"
            >
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-ink-muted">
                <BookOpen className="h-3.5 w-3.5 text-ink" strokeWidth={1.6} />
                <span>{c.cardDiaryLabel}</span>
              </p>
              <p className="mt-1 font-display text-base font-bold tabular-nums text-ink">
                ₹{card.totalSpent.toLocaleString("en-IN")} ({card.entryCount}{" "}
                entries)
              </p>
            </div>
          );
        }

        if (card.href === "#set-location") {
          return (
            <button
              key={`loc-link-${idx}`}
              type="button"
              data-testid="chat-set-location-chip"
              onClick={onOpenLocation}
              className="inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-2 rounded-full border border-ink bg-lime px-4 py-2 text-xs font-bold text-ink transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <span>{locale === "hi" ? card.labelHi : card.labelEn}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} />
            </button>
          );
        }

        return (
          <Link
            key={`link-${idx}`}
            href={card.href}
            className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-full border border-ink bg-lime px-4 py-2 text-xs font-bold text-ink transition-transform active:scale-95"
          >
            <span>{locale === "hi" ? card.labelHi : card.labelEn}</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} />
          </Link>
        );
      })}
    </div>
  );
}
