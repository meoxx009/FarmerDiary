"use client";

import { motion, useReducedMotion } from "motion/react";
import { Landmark } from "lucide-react";
import type { PricesDataPayload } from "@/hooks/use-prices-data";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import { EmptyState, Glass } from "@/components/ui";
import { CountUp } from "@/components/motion";

export function MspTab({
  data,
  locale,
  t,
}: {
  data: PricesDataPayload;
  locale: Locale;
  t: TranslationDictionary;
}) {
  const prefersReduced = useReducedMotion();
  const m = t.pricesPage.msp;
  const cropName = locale === "hi" ? data.crop.nameHi : data.crop.nameEn;
  const mspValue = data.msp?.pricePerQuintal ?? null;

  if (mspValue === null) {
    const isNotApplicable = !data.msp || data.msp.season === "N/A";
    return (
      <Glass variant="frost" diaryLines className="flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow">
            {m.title} • {cropName}
          </p>
          <span className="text-xs font-medium text-ink-muted">
            {m.sourceLabel}
          </span>
        </div>

        <EmptyState
          icon={Landmark}
          message={isNotApplicable ? m.notApplicable : m.notLoaded}
        />
      </Glass>
    );
  }

  const modalVal = data.latestPrice.modal;
  const maxBar = Math.max(modalVal, mspValue, 1);
  const modalPct = Math.round((modalVal / maxBar) * 100);
  const mspPct = Math.round((mspValue / maxBar) * 100);
  const diff = modalVal - mspValue;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* MSP Summary Card */}
      <Glass
        variant="blue"
        className="flex flex-col justify-between gap-4 p-6 lg:col-span-5"
      >
        <div className="flex flex-col gap-2">
          <p className="eyebrow">
            {m.title} • {cropName}
          </p>
          <p className="key-number text-ink">
            ₹<CountUp value={mspValue} />
            <span className="ml-1.5 font-sans text-sm font-medium text-ink-muted">
              / qtl
            </span>
          </p>
          <p className="text-sm font-semibold text-ink">
            {m.seasonLabel}: {data.msp?.season}
          </p>
        </div>

        <div className="border-t border-ink/12 pt-3 text-xs text-ink-muted">
          {data.msp?.source ?? m.sourceLabel}
        </div>
      </Glass>

      {/* Two-Bar Comparison: Modal vs MSP */}
      <Glass
        variant="frost"
        diaryLines
        className="flex flex-col justify-between gap-5 p-6 lg:col-span-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-ink">
            {m.compareTitle}
          </h2>
          <span className="rounded-full border border-ink/20 bg-white/80 px-3 py-1 text-xs font-semibold text-ink tabular-nums">
            {diff >= 0 ? `+₹${diff}` : `-₹${Math.abs(diff)}`} (
            {diff >= 0 ? m.aboveMsp : m.belowMsp})
          </span>
        </div>

        <div className="flex flex-col gap-5">
          {/* Bar 1: Modal Price */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm font-semibold text-ink">
              <span>{m.modalBarLabel}</span>
              <span className="tabular-nums">
                ₹{modalVal.toLocaleString("en-IN")}/qtl
              </span>
            </div>
            <div className="h-5 w-full overflow-hidden rounded-full border border-ink/12 bg-blue-soft/60">
              <motion.div
                initial={prefersReduced ? { width: `${modalPct}%` } : { width: 0 }}
                animate={{ width: `${modalPct}%` }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 200, damping: 24 }
                }
                className="h-full rounded-full bg-blue"
              />
            </div>
          </div>

          {/* Bar 2: Official MSP */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm font-semibold text-ink">
              <span>{m.mspBarLabel}</span>
              <span className="tabular-nums">
                ₹{mspValue.toLocaleString("en-IN")}/qtl
              </span>
            </div>
            <div className="h-5 w-full overflow-hidden rounded-full border border-ink/12 bg-blue-soft/60">
              <motion.div
                initial={prefersReduced ? { width: `${mspPct}%` } : { width: 0 }}
                animate={{ width: `${mspPct}%` }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 200, damping: 24, delay: 0.08 }
                }
                className="h-full rounded-full border-r border-ink/30 bg-lime"
              />
            </div>
          </div>
        </div>
      </Glass>
    </div>
  );
}
