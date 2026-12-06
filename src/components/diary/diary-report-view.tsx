"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen, Printer } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { useToday } from "@/hooks/use-today";
import { listCrops } from "@/lib/data";
import { formatDateForLocale } from "@/lib/season";
import { db } from "@/lib/dexie";
import { aggregateSeasonExpenses, normalizeDiaryCategory } from "@/lib/engine";
import type { Expense, Season } from "@/lib/types";
import { Button, EmptyState, Glass } from "@/components/ui";

export function DiaryReportView() {
  const searchParams = useSearchParams();
  const seasonIdParam = searchParams.get("seasonId") ?? "";

  const { locale, t } = useI18n();
  const d = t.diaryPage;
  const { today } = useToday();
  const crops = listCrops();

  const [loaded, setLoaded] = React.useState(false);
  const [season, setSeason] = React.useState<Season | null>(null);
  const [entries, setEntries] = React.useState<ReadonlyArray<Expense>>([]);

  React.useEffect(() => {
    let active = true;
    async function load() {
      const [allSeasons, allExpenses] = await Promise.all([
        db.seasons.toArray().catch(() => []),
        db.expenses.toArray().catch(() => []),
      ]);
      if (!active) return;

      const sortedSeasons = [...allSeasons].sort((a, b) =>
        (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
      );
      const selected =
        (seasonIdParam && sortedSeasons.find((s) => s.id === seasonIdParam)) ||
        sortedSeasons[0] ||
        null;

      const filtered = selected
        ? allExpenses
            .filter((e) => e.seasonId === selected.id)
            .sort((a, b) => a.date.localeCompare(b.date))
        : [];

      setSeason(selected);
      setEntries(filtered);
      setLoaded(true);
    }
    load();
    return () => {
      active = false;
    };
  }, [seasonIdParam]);

  const aggregation = React.useMemo(
    () => aggregateSeasonExpenses(entries, season?.expectedYieldQtl),
    [entries, season?.expectedYieldQtl]
  );

  const cropLabel = React.useMemo(() => {
    if (!season) return "";
    const found = crops.find((c) => c.id === season.crop);
    return found ? (locale === "hi" ? found.nameHi : found.nameEn) : season.crop;
  }, [season, crops, locale]);

  const generatedDate = formatDateForLocale(today, locale, "full");

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      {/* Screen-only action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/diary"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/20 bg-white/80 px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>{d.reportBackBtn}</span>
        </Link>

        {season && (
          <Button
            type="button"
            variant="primary"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" strokeWidth={1.5} />
            <span>{d.reportPrintBtn}</span>
          </Button>
        )}
      </div>

      {!loaded ? (
        <Glass variant="frost" className="p-8 text-center text-sm text-ink-muted">
          {t.foundation.skeletonLabel}
        </Glass>
      ) : !season ? (
        <Glass variant="frost" className="p-6">
          <EmptyState icon={BookOpen} message={d.reportNoSeason} />
        </Glass>
      ) : (
        <article className="rounded-[24px] border border-ink/20 bg-white p-6 text-ink shadow-sm sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          {/* Print report header */}
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-4">
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-ink-muted">
                {t.brand.name}
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
                {d.reportTitle}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">{d.reportSubtitle}</p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs font-semibold text-ink-muted">
                {d.reportGeneratedOn}
              </p>
              <p className="text-sm font-bold text-ink">{generatedDate}</p>
            </div>
          </header>

          {/* Season summary block */}
          <section className="mt-6">
            <h2 className="text-xs font-bold tracking-wider uppercase text-ink-muted">
              {d.reportSeasonSection}
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-4 rounded-2xl border border-ink/15 bg-ivory p-4 sm:grid-cols-4 print:bg-white">
              <div>
                <p className="text-xs text-ink-muted">{d.seasonNameLabel}</p>
                <p className="mt-0.5 font-bold text-ink">{season.name}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">{d.cropLabel}</p>
                <p className="mt-0.5 font-bold text-ink">{cropLabel}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">{d.seasonTypeLabel}</p>
                <p className="mt-0.5 font-bold text-ink">
                  {d.seasonTypes[season.seasonType]}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">{d.areaLabel}</p>
                <p className="mt-0.5 font-bold tabular-nums text-ink">
                  {season.areaAcres !== undefined
                    ? `${season.areaAcres} ${d.areaUnit}`
                    : "—"}
                </p>
              </div>
            </div>
          </section>

          {/* Category totals & grand total */}
          <section className="mt-6">
            <h2 className="text-xs font-bold tracking-wider uppercase text-ink-muted">
              {d.reportCategorySection}
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {aggregation.categoryShares.map((share) => (
                <div
                  key={share.category}
                  className="rounded-xl border border-ink/15 px-3.5 py-2.5"
                >
                  <p className="text-xs text-ink-muted">
                    {d.categories[share.category]}
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold tabular-nums text-ink">
                    ₹{Math.round(share.amount).toLocaleString("en-IN")}
                  </p>
                </div>
              ))}
              <div className="rounded-xl border-2 border-ink bg-blue-soft/45 px-3.5 py-2.5 print:bg-white">
                <p className="text-xs font-semibold text-ink">
                  {d.seasonTotalLabel}
                </p>
                <p className="mt-0.5 font-display text-lg font-extrabold tabular-nums text-ink">
                  ₹{Math.round(aggregation.totalSpent).toLocaleString("en-IN")}
                </p>
                {aggregation.costPerQuintal !== null && (
                  <p className="mt-0.5 text-xs font-medium text-ink">
                    {d.costPerQuintalLabel}: ₹
                    {Math.round(aggregation.costPerQuintal).toLocaleString(
                      "en-IN"
                    )}
                    /qtl
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Entries table */}
          <section className="mt-6">
            <h2 className="text-xs font-bold tracking-wider uppercase text-ink-muted">
              {d.reportEntriesSection}
            </h2>
            {entries.length === 0 ? (
              <p className="mt-2 text-sm text-ink-muted">{d.emptyEntries}</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-ink text-xs uppercase text-ink-muted">
                      <th className="py-2 pr-3">{d.reportColDate}</th>
                      <th className="py-2 pr-3">{d.reportColCategory}</th>
                      <th className="py-2 pr-3">{d.reportColNote}</th>
                      <th className="py-2 text-right">{d.reportColAmount}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry, idx) => {
                      const cat = normalizeDiaryCategory(entry.category);
                      return (
                        <tr
                          key={entry.id}
                          className={
                            idx % 2 === 1
                              ? "border-b border-ink/12 bg-blue-soft/30 print:bg-white"
                              : "border-b border-ink/12"
                          }
                        >
                          <td className="py-2 pr-3 tabular-nums">{entry.date}</td>
                          <td className="py-2 pr-3 font-medium">
                            {d.categories[cat]}
                          </td>
                          <td className="py-2 pr-3 text-ink-muted">
                            {entry.note ?? "—"}
                          </td>
                          <td className="py-2 text-right font-semibold tabular-nums">
                            ₹{Math.round(entry.amount).toLocaleString("en-IN")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Mandatory footer */}
          <footer className="mt-8 border-t border-ink/20 pt-4 text-center text-xs font-semibold tracking-wide text-ink-muted">
            {d.reportFooter}
          </footer>
        </article>
      )}
    </div>
  );
}
