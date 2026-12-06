"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen } from "lucide-react";
import type { HomeDashboardData } from "@/hooks/use-home-dashboard";
import type { TranslationDictionary } from "@/i18n/types";
import { Button, EmptyState, Glass } from "@/components/ui";
import { CountUp } from "@/components/motion";

export function SeasonSnapshot({
  data,
  t,
}: {
  data: HomeDashboardData;
  t: TranslationDictionary;
}) {
  const s = t.homeDashboard.seasonTile;

  return (
    <Glass
      variant="frost"
      diaryLines
      className="flex h-full flex-col justify-between gap-4 p-5 sm:p-6 lg:col-span-6"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow">{s.eyebrow}</p>
        <Link
          href="/diary"
          className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <span>{s.openDiary}</span>
          <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
        </Link>
      </div>

      {data.seasonExpenseCount > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-ink-muted">{s.spentLabel}</p>
          <p className="key-number text-ink">
            ₹<CountUp value={data.seasonSpentTotal} />
          </p>
          <p className="text-sm text-ink-muted">
            {data.seasonExpenseCount} {s.entriesSuffix}
          </p>
        </div>
      ) : (
        <EmptyState
          icon={BookOpen}
          message={s.emptyText}
          action={
            <Button variant="secondary" size="sm" showDot={false} asChild>
              <Link href="/diary">{s.addExpense}</Link>
            </Button>
          }
        />
      )}
    </Glass>
  );
}
