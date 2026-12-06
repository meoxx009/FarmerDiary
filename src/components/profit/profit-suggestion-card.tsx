"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import type { ProfitSuggestion } from "@/lib/engine";
import type { ConfidenceLevel } from "@/lib/types";
import { formatInr } from "@/lib/format";
import { AIDisclaimer, ConfidenceBadge, Glass } from "@/components/ui";

export interface ProfitHistoryInsight {
  status: "ready" | "insufficient";
  rangeLow: number;
  rangeHigh: number;
  confidence: ConfidenceLevel;
  reason: string;
}

export interface ProfitSuggestionCardProps {
  suggestion: ProfitSuggestion;
  cityAName: string;
  cityBName: string | null;
  formattedDate: string;
  historyInsight?: ProfitHistoryInsight | null;
}

export function ProfitSuggestionCard({
  suggestion,
  cityAName,
  cityBName,
  formattedDate,
  historyInsight,
}: ProfitSuggestionCardProps) {
  const { locale, t } = useI18n();
  const p = t.profitPage;

  if (suggestion.kind === "invalid") {
    return null;
  }

  let headlineSentence = "";
  if (suggestion.kind === "single_only") {
    headlineSentence = p.suggestionSingleOnly
      .replace("{cityA}", cityAName)
      .replace("{profit}", formatInr(suggestion.profit));
  } else if (suggestion.kind === "similar") {
    headlineSentence = p.suggestionSimilar;
  } else {
    const winnerName =
      suggestion.winner === "A" ? cityAName : (cityBName ?? cityAName);
    const reasonText = p.suggestionReasons[suggestion.mainReason];
    const diffRounded = new Intl.NumberFormat(
      locale === "hi" ? "hi-IN" : "en-IN",
      { maximumFractionDigits: 0 }
    ).format(Math.round(suggestion.profitDiff));

    if (suggestion.profitDiffPct !== null) {
      const pctRounded = new Intl.NumberFormat(
        locale === "hi" ? "hi-IN" : "en-IN",
        { maximumFractionDigits: 1 }
      ).format(suggestion.profitDiffPct);
      headlineSentence = p.suggestionBetterWithPct
        .replace("{winner}", winnerName)
        .replace("{diff}", diffRounded)
        .replace("{pct}", pctRounded)
        .replace("{reason}", reasonText);
    } else {
      headlineSentence = p.suggestionBetterNoPct
        .replace("{winner}", winnerName)
        .replace("{diff}", diffRounded)
        .replace("{reason}", reasonText);
    }
  }

  return (
    <Glass
      variant="frost"
      data-testid="profit-suggestion-card"
      className="flex flex-col gap-3 p-5 sm:p-6"
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-3 w-3 shrink-0 rounded-full border border-ink/30 bg-lime"
        />
        <p className="eyebrow">{p.suggestionTitle}</p>
      </div>

      <p className="font-display text-lg font-extrabold text-ink sm:text-xl">
        {headlineSentence}
      </p>

      {suggestion.lossWarning && (
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-warn">
          <AlertTriangle className="h-4 w-4 shrink-0 text-warn" strokeWidth={1.8} />
          <span>{p.suggestionLossWarning}</span>
        </p>
      )}

      {suggestion.beforeSeasonCost && (
        <p className="text-xs font-medium text-ink-muted">
          {p.suggestionBeforeSeasonNote}
        </p>
      )}

      {historyInsight && (
        <div
          data-testid="profit-history-insight"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-ink/12 bg-white/70 px-3.5 py-2.5 text-xs"
        >
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">{historyInsight.reason}</p>
            <p className="mt-0.5 tabular-nums text-ink-muted">
              {formatInr(historyInsight.rangeLow)} – {formatInr(historyInsight.rangeHigh)} / qtl
            </p>
          </div>
          <ConfidenceBadge
            level={historyInsight.confidence}
            label={
              historyInsight.confidence === "High"
                ? t.homeDashboard.decision.confidenceHigh
                : historyInsight.confidence === "Medium"
                  ? t.homeDashboard.decision.confidenceMedium
                  : t.homeDashboard.decision.confidenceLow
            }
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="text-xs font-medium text-ink-muted">
          {p.suggestionPricesAsOf.replace("{date}", formattedDate)}
        </p>
        <Link
          href="/advice"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-ink/20 bg-white/80 px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-blue-soft/60"
        >
          <span>{p.see7DayAdviceLink}</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
        </Link>
      </div>

      <AIDisclaimer />
    </Glass>
  );
}
