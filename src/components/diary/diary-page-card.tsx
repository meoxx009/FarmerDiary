"use client";

import * as React from "react";
import { BookOpen, Pencil, Trash2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { TranslationDictionary } from "@/i18n/types";
import { normalizeDiaryCategory } from "@/lib/engine";
import type { Expense, Season } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EmptyState, Glass } from "@/components/ui";

export interface DiaryPageCardProps {
  t: TranslationDictionary;
  season: Season;
  entries: ReadonlyArray<Expense>;
  onEditEntry: (entry: Expense) => void;
  onDeleteEntry: (entry: Expense) => void;
}

export function DiaryPageCard({
  t,
  season,
  entries,
  onEditEntry,
  onDeleteEntry,
}: DiaryPageCardProps) {
  const d = t.diaryPage;
  const prefersReduced = useReducedMotion();

  return (
    <Glass
      variant="frost"
      diaryLines
      className="relative overflow-visible pt-12 pb-6 px-5 sm:px-7"
    >
      {/* Blue bookmark ribbon anchored at top-left */}
      <div
        aria-hidden="true"
        className="absolute top-0 left-6 z-20 flex flex-col items-center"
      >
        <div className="flex items-center gap-1.5 border-x border-b border-ink/25 bg-blue px-3 py-1.5 text-[11px] font-bold tracking-wider uppercase text-ink shadow-xs">
          <span>{d.bookmarkLabel}</span>
        </div>
        <div
          className="h-2.5 w-full bg-blue border-x border-ink/25"
          style={{
            clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 42%, 0 100%)",
          }}
        />
      </div>

      {/* Tiny tilted blue sticker at top-right */}
      <div
        aria-hidden="true"
        className="absolute top-3 right-5 z-20 -rotate-3 rounded-lg border border-ink/25 bg-blue-soft px-2.5 py-1 text-[11px] font-bold tracking-widest uppercase text-ink shadow-xs"
      >
        {d.diarySticker}
      </div>

      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-b border-ink/15 pb-3">
        <div>
          <p className="eyebrow">{season.name}</p>
          <h2 className="mt-0.5 font-display text-xl font-extrabold text-ink">
            {d.entriesTitle}
          </h2>
        </div>
        <span className="rounded-full border border-ink/15 bg-white/75 px-3 py-1 text-xs font-semibold text-ink">
          {d.seasonTypes[season.seasonType].split(" ")[0]} • {season.year}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="mt-5">
          <EmptyState icon={BookOpen} message={d.emptyEntries} />
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {entries.map((entry) => {
            const cat = normalizeDiaryCategory(entry.category);
            return (
              <li
                key={entry.id}
                className="relative flex flex-col gap-2 rounded-2xl bg-white/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-ink/15 bg-blue-soft/80 px-2.5 py-0.5 text-xs font-semibold text-ink">
                      {d.categories[cat]}
                    </span>
                    <span className="text-xs font-medium tabular-nums text-ink-muted">
                      {entry.date}
                    </span>
                  </div>
                  {entry.note && (
                    <p className="mt-1.5 text-sm font-medium text-ink">
                      {entry.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span className="font-display text-lg font-extrabold tabular-nums text-ink">
                    ₹{Math.round(entry.amount).toLocaleString("en-IN")}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEditEntry(entry)}
                      aria-label={`${d.editBtn} ${d.categories[cat]}`}
                      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-ink/15 bg-white/80 text-ink transition-colors hover:bg-blue-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      <Pencil className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry)}
                      aria-label={`${d.deleteBtn} ${d.categories[cat]}`}
                      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-ink/15 bg-white/80 text-ink transition-colors hover:border-warn/50 hover:text-warn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                {/* Subtle handwriting-style underline draw animation */}
                <motion.span
                  aria-hidden="true"
                  initial={prefersReduced ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                  }
                  style={{ originX: 0 }}
                  className={cn(
                    "pointer-events-none absolute right-4 bottom-0 left-4 h-[1.5px] bg-ink/20"
                  )}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Glass>
  );
}
