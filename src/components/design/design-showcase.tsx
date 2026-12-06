"use client";

import * as React from "react";
import { Languages, Sprout } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { useMotionStore } from "@/stores/motion-store";
import { PageTransition } from "@/components/motion";
import { Glass, HeadlineDot, Toggle } from "@/components/ui";
import { TokensAndTypographySection } from "./tokens-and-typo";
import { InteractiveSections } from "./interactive-sections";
import { DataAndMotionSections } from "./data-and-motion";

export function DesignShowcase() {
  const { locale, toggleLocale, t } = useI18n();
  const { reducedMotionPreview, setReducedMotionPreview } = useMotionStore();

  return (
    <PageTransition className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8 sm:py-10">
      {/* Top Dev Header */}
      <header>
        <Glass
          variant="clear"
          refractionEdge
          pill
          className="flex min-h-[56px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
              <Sprout className="h-4 w-4 text-ink" strokeWidth={1.5} />
            </span>
            <span className="font-display text-base font-extrabold text-ink">
              {t.brand.name}
            </span>
            <span className="glass-ink px-3 py-1 text-[11px] font-medium">
              {t.design.devOnlyTag}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleLocale}
            aria-label={t.lang.toggleLabel}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-ink/12 bg-white/75 px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <Languages className="h-4 w-4 text-ink" strokeWidth={1.5} />
            <span>{locale === "hi" ? t.lang.en : t.lang.hi}</span>
          </button>
        </Glass>
      </header>

      {/* Hero + Reduced Motion Preview Control */}
      <Glass
        variant="frost"
        diaryLines
        className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:flex-row lg:items-center"
      >
        <div className="flex max-w-2xl flex-col gap-2">
          <p className="eyebrow">{t.design.eyebrow}</p>
          <h1 className="font-display text-3xl font-extrabold text-ink sm:text-4xl">
            <HeadlineDot text={t.design.title} dotSize="lg" />
          </h1>
          <p className="text-base text-ink-muted">{t.design.subtitle}</p>
        </div>

        <Toggle
          checked={reducedMotionPreview}
          onCheckedChange={setReducedMotionPreview}
          label={t.design.reducedMotionLabel}
          description={t.design.reducedMotionDesc}
          className="w-full shrink-0 lg:w-auto lg:min-w-[300px]"
        />
      </Glass>

      {/* Bento Sections 1 - 10 */}
      <TokensAndTypographySection t={t} />
      <InteractiveSections t={t} />
      <DataAndMotionSections t={t} />

      <footer className="pb-4 text-center text-xs text-ink-muted">
        {t.brand.name}
      </footer>
    </PageTransition>
  );
}
