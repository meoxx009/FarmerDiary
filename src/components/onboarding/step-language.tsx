"use client";

import { Check, Languages } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import type { Locale } from "@/i18n/types";
import { cn } from "@/lib/utils";
import { Glass } from "@/components/ui";

export function StepLanguage() {
  const { locale, setLocale, t } = useI18n();
  const ob = t.onboarding;

  const options: ReadonlyArray<{
    code: Locale;
    title: string;
    sub: string;
  }> = [
    { code: "hi", title: ob.langHiTitle, sub: ob.langHiSub },
    { code: "en", title: ob.langEnTitle, sub: ob.langEnSub },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-2xl font-extrabold text-ink">
          {ob.step1Title}
        </h2>
        <p className="text-base text-ink-muted">{ob.step1Sub}</p>
      </div>

      <div
        role="radiogroup"
        aria-label={ob.step1Title}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        {options.map((opt) => {
          const isSelected = locale === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setLocale(opt.code)}
              className="text-left rounded-[24px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory"
            >
              <Glass
                variant={isSelected ? "blue" : "clear"}
                className={cn(
                  "flex min-h-[128px] flex-col justify-between gap-4 p-5 transition-colors",
                  isSelected && "border-ink/30"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/12 bg-white/75">
                    <Languages className="h-5 w-5 text-ink" strokeWidth={1.5} />
                  </span>

                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full border transition-colors",
                      isSelected
                        ? "border-ink/35 bg-lime text-ink"
                        : "border-ink/20 bg-white/65 text-transparent"
                    )}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  </span>
                </div>

                <div>
                  <p className="font-display text-2xl font-extrabold text-ink">
                    {opt.title}
                  </p>
                  <p className="mt-0.5 text-sm text-ink-muted">{opt.sub}</p>
                </div>
              </Glass>
            </button>
          );
        })}
      </div>
    </div>
  );
}
