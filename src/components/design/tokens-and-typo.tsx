"use client";

import * as React from "react";
import { Check, X } from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import { Glass, HeadlineDot } from "@/components/ui";

interface SwatchDef {
  id: keyof TranslationDictionary["design"]["tokens"];
  cssVar: string;
  bgClass: string;
  textClass: string;
  borderClass?: string;
}

const SWATCH_DEFS: ReadonlyArray<SwatchDef> = [
  { id: "ivory", cssVar: "--ivory", bgClass: "bg-ivory", textClass: "text-ink" },
  { id: "white", cssVar: "--white", bgClass: "bg-white", textClass: "text-ink" },
  { id: "ink", cssVar: "--ink", bgClass: "bg-ink", textClass: "text-white" },
  { id: "blue", cssVar: "--blue", bgClass: "bg-blue", textClass: "text-ink" },
  { id: "blueSoft", cssVar: "--blue-soft", bgClass: "bg-blue-soft", textClass: "text-ink" },
  { id: "lime", cssVar: "--lime", bgClass: "bg-lime", textClass: "text-ink" },
  { id: "warn", cssVar: "--warn", bgClass: "bg-warn", textClass: "text-white" },
];

export function TokensAndTypographySection({
  t,
}: {
  t: TranslationDictionary;
}) {
  const d = t.design;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* 1. Colour Tokens */}
      <Glass variant="frost" className="flex flex-col gap-5 p-6 lg:col-span-7">
        <p className="eyebrow">{d.sections.tokens}</p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SWATCH_DEFS.map((swatch) => {
            const info = d.tokens[swatch.id];
            return (
              <Glass
                key={swatch.id}
                variant="clear"
                className="flex flex-col gap-2.5 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/20 ${swatch.bgClass}`}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-display text-sm font-extrabold text-ink">
                        {info.name}
                      </p>
                      <p className="font-mono text-xs text-ink-muted">{info.hex}</p>
                    </div>
                  </div>
                </div>

                <p className="text-sm font-medium text-ink">{info.usage}</p>

                <div className="flex flex-col gap-1 border-t border-ink/12 pt-2 text-xs text-ink-muted">
                  <p className="flex items-start gap-1.5">
                    <Check
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="text-ink">{d.doPrefix}:</strong> {info.doNote}
                    </span>
                  </p>
                  <p className="flex items-start gap-1.5">
                    <X
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="text-ink">{d.dontPrefix}:</strong>{" "}
                      {info.dontNote}
                    </span>
                  </p>
                </div>
              </Glass>
            );
          })}
        </div>
      </Glass>

      {/* 2. Typography Scale */}
      <Glass
        variant="frost"
        diaryLines
        className="flex flex-col justify-between gap-5 p-6 lg:col-span-5"
      >
        <p className="eyebrow">{d.sections.typography}</p>

        <div className="flex flex-col gap-5">
          <div className="border-b border-ink/12 pb-3">
            <p className="text-xs text-ink-muted">{d.typoSamples.eyebrowLabel}</p>
            <p className="eyebrow mt-1.5 text-ink">{d.typoSamples.eyebrowText}</p>
          </div>

          <div className="border-b border-ink/12 pb-3">
            <p className="text-xs text-ink-muted">{d.typoSamples.headlineLabel}</p>
            <h2 className="font-display mt-1 text-2xl font-extrabold text-ink sm:text-3xl">
              <HeadlineDot text={d.typoSamples.headlineText} dotSize="md" />
            </h2>
          </div>

          <div className="border-b border-ink/12 pb-3">
            <p className="text-xs text-ink-muted">{d.typoSamples.numberLabel}</p>
            <p className="key-number mt-1 text-ink">{d.typoSamples.numberValue}</p>
          </div>

          <div className="border-b border-ink/12 pb-3">
            <p className="text-xs text-ink-muted">{d.typoSamples.bodyLabel}</p>
            <p className="mt-1 text-base text-ink">{d.typoSamples.bodyText}</p>
          </div>

          <div>
            <p className="text-xs text-ink-muted">{d.typoSamples.hindiLabel}</p>
            <p className="font-hindi mt-1 text-lg font-medium text-ink">
              {d.typoSamples.hindiText}
            </p>
          </div>
        </div>
      </Glass>
    </div>
  );
}
