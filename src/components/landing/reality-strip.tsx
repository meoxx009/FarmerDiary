"use client";

import * as React from "react";
import { useInView } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { CountUp } from "@/components/motion";

/**
 * Reality strip statistics.
 * Verify figures against original reports before production release:
 * - 86.1%: Agriculture Census 2015-16 (share of operational holdings in small + marginal categories)
 * - ₹3,798 / ₹10,218: NSS 77th Round, MoSPI (Situation Assessment of Agricultural Households, crop cultivation vs total monthly income)
 * - 50.2%: NSS 77th Round, MoSPI (share of agricultural households reporting debt)
 */
const REALITY_FIGURES = {
  smallMarginalPct: 86.1,
  cropIncomeInr: 3798,
  totalIncomeInr: 10218,
  indebtedHouseholdsPct: 50.2,
} as const;

export function RealityStrip() {
  const { locale, t } = useI18n();
  const r = t.landingPage.reality;
  const intlLocale: "hi-IN" | "en-IN" = locale === "hi" ? "hi-IN" : "en-IN";

  const stripRef = React.useRef<HTMLElement | null>(null);
  const inView = useInView(stripRef, { once: true, amount: 0.25 });

  const formattedTotalIncome = React.useMemo(
    () =>
      new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(REALITY_FIGURES.totalIncomeInr),
    [intlLocale]
  );

  return (
    <section
      ref={stripRef}
      id="why-farmerdiary"
      aria-labelledby="reality-strip-eyebrow"
      className="landing-section w-full py-6 sm:py-10"
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
        <div className="border-y border-ink/15 py-8 sm:py-10">
          <p id="reality-strip-eyebrow" className="eyebrow mb-6 text-ink-muted">
            {r.eyebrow}
          </p>

          {/* Three real numbers in ONE slim row (stacked on mobile, no cards/charts) */}
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-3 sm:gap-8">
            <div data-testid="reality-stat-holdings" className="flex flex-col gap-1.5">
              <p className="key-number font-num text-ink">
                <CountUp
                  value={REALITY_FIGURES.smallMarginalPct}
                  minimumFractionDigits={1}
                  maximumFractionDigits={1}
                  locale={intlLocale}
                  start={inView}
                />
                %
              </p>
              <p className="max-w-xs text-sm leading-snug text-ink-muted sm:text-base">
                {r.stat1Caption}
              </p>
            </div>

            <div data-testid="reality-stat-income" className="flex flex-col gap-1.5">
              <p className="key-number font-num text-ink">
                ₹
                <CountUp
                  value={REALITY_FIGURES.cropIncomeInr}
                  locale={intlLocale}
                  start={inView}
                />
              </p>
              <p className="max-w-xs text-sm leading-snug text-ink-muted sm:text-base">
                {r.stat2BeforeTotal ? `${r.stat2BeforeTotal} ` : ""}
                <span className="font-num font-medium text-ink">
                  {formattedTotalIncome}
                </span>{" "}
                {r.stat2AfterTotal}
              </p>
            </div>

            <div data-testid="reality-stat-debt" className="flex flex-col gap-1.5">
              <p className="key-number font-num text-ink">
                <CountUp
                  value={REALITY_FIGURES.indebtedHouseholdsPct}
                  minimumFractionDigits={1}
                  maximumFractionDigits={1}
                  locale={intlLocale}
                  start={inView}
                />
                %
              </p>
              <p className="max-w-xs text-sm leading-snug text-ink-muted sm:text-base">
                {r.stat3Caption}
              </p>
            </div>
          </div>

          <p
            data-testid="reality-sources-line"
            className="mt-6 text-xs font-medium tracking-wide text-ink-muted"
          >
            {r.sourcesLine}
          </p>
        </div>
      </div>
    </section>
  );
}
