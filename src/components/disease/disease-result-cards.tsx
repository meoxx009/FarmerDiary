"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  HelpCircle,
  Leaf,
  Microscope,
  ShieldAlert,
  Sprout,
} from "lucide-react";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import type { DiseaseDiagnosis } from "@/lib/ai/disease-schema";
import {
  AIDisclaimer,
  ConfidenceBadge,
  DemoDataChip,
  Glass,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui";

export interface DiseaseResultCardsProps {
  t: TranslationDictionary;
  locale: Locale;
  result: DiseaseDiagnosis;
  isDemo: boolean;
}

export function DiseaseResultCards({
  t,
  locale,
  result,
  isDemo,
}: DiseaseResultCardsProps) {
  const dp = t.diseasePage;
  const dec = t.homeDashboard.decision;

  const confidenceLabels = {
    High: dec.confidenceHigh,
    Medium: dec.confidenceMedium,
    Low: dec.confidenceLow,
  } as const;

  const isLow = result.confidence === "Low";

  return (
    <div className="flex flex-col gap-4">
      {/* Low confidence KVK consultation alert */}
      {isLow && (
        <Glass
          variant="frost"
          role="alert"
          className="border-2 border-warn/60 bg-white/90 p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-warn"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <div>
              <p className="font-display text-base font-extrabold text-warn">
                {dp.lowConfidenceAlert}
              </p>
              {result.notes && (
                <p className="mt-1 text-sm text-ink-muted">{result.notes}</p>
              )}
            </div>
          </div>
        </Glass>
      )}

      {/* Condition summary + Confidence ("Indicative" with tooltip) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Glass variant="blue" className="p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow">{dp.resultConditionTitle}</p>
            {isDemo && <DemoDataChip label={t.foundation.demoChip} />}
          </div>
          <h2 className="mt-2 font-display text-xl font-extrabold text-ink sm:text-2xl">
            {result.possibleCondition}
          </h2>
          {result.notes && !isLow && (
            <p className="mt-2 text-sm text-ink-muted">{result.notes}</p>
          )}
        </Glass>

        <Glass variant="frost" className="p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow">{dp.resultConfidenceTitle}</p>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={dp.indicativeBadge}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border border-ink/20 bg-white/80 px-2.5 py-1 text-xs font-semibold text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                >
                  <span>{dp.indicativeBadge}</span>
                  <HelpCircle className="h-3.5 w-3.5 text-ink" strokeWidth={1.6} />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs leading-relaxed">
                {dp.indicativeTooltip}
              </TooltipContent>
            </Tooltip>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <ConfidenceBadge
              level={result.confidence}
              label={confidenceLabels[result.confidence]}
            />
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
            {dp.indicativeTooltip}
          </p>
        </Glass>
      </div>

      {/* Sectioned result grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Glass variant="frost" className="p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
              <Microscope className="h-4 w-4 text-ink" strokeWidth={1.5} />
            </span>
            <h3 className="font-display text-base font-bold text-ink">
              {dp.resultCauseTitle}
            </h3>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
            {result.possibleCause}
          </p>
        </Glass>

        <Glass variant="frost" className="p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
              <CheckCircle2 className="h-4 w-4 text-ink" strokeWidth={1.5} />
            </span>
            <h3 className="font-display text-base font-bold text-ink">
              {dp.resultWhatToDoTitle}
            </h3>
          </div>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
            {result.whatToDo.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </Glass>

        <Glass variant="frost" className="p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
              <Sprout className="h-4 w-4 text-ink" strokeWidth={1.5} />
            </span>
            <h3 className="font-display text-base font-bold text-ink">
              {dp.resultOrganicTitle}
            </h3>
          </div>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
            {result.organicOptions.map((opt) => (
              <li key={opt}>{opt}</li>
            ))}
          </ul>
        </Glass>

        <Glass variant="frost" className="p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
              <FlaskConical className="h-4 w-4 text-ink" strokeWidth={1.5} />
            </span>
            <h3 className="font-display text-base font-bold text-ink">
              {dp.resultChemicalTitle}
            </h3>
          </div>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
            {result.chemicalOptions.map((opt) => (
              <li key={opt}>{opt}</li>
            ))}
          </ul>
        </Glass>
      </div>

      {/* Risk & Safety */}
      <Glass variant="clear" className="p-5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full border border-warn/30 bg-white">
            <ShieldAlert className="h-4 w-4 text-warn" strokeWidth={1.5} />
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            {dp.resultRiskTitle}
          </h3>
        </div>
        <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-ink">
          {result.riskAndSafety.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Glass>

      {/* Mandatory AI Disclaimer */}
      <AIDisclaimer
        showPrefix={false}
        text={locale === "hi" ? t.foundation.aiBannerHi : t.foundation.aiBanner}
      />
    </div>
  );
}

export { Leaf };
