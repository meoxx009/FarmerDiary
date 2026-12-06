"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { Glass } from "@/components/ui/glass";
import { HeadlineDot } from "@/components/ui/headline-dot";
import { LandingFooter } from "@/components/landing/landing-footer";

export default function PrivacyPage() {
  const { t } = useI18n();
  const l = t.landingPage.legal;

  return (
    <div className="flex min-h-[calc(100dvh-76px)] flex-col justify-between">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14">
        <Link
          href="/"
          className="inline-flex min-h-[44px] w-fit items-center gap-2 text-sm font-semibold text-ink hover:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          <span>{l.backToLanding}</span>
        </Link>

        {/* Visible draft notice banner */}
        <div
          role="note"
          data-testid="legal-draft-banner"
          className="flex items-center gap-2.5 rounded-[20px] border border-blue bg-blue-soft/60 px-4 py-3 text-sm font-semibold text-ink"
        >
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-warn"
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <span>{l.draftBanner}</span>
        </div>

        <Glass variant="solid-frost" className="flex flex-col gap-6 p-6 sm:p-9">
          <div className="flex flex-col gap-2">
            <h1 className="landing-h2 font-display text-ink">
              <HeadlineDot text={l.privacyTitle} dotSize="md" />
            </h1>
            <p className="text-base text-ink-muted">{l.privacySubtitle}</p>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-bold text-ink">
              {l.privacyCollectedTitle}
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-muted sm:text-base">
              {l.privacyCollectedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-bold text-ink">
              {l.privacyDeviceTitle}
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-muted sm:text-base">
              {l.privacyDeviceItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg font-bold text-ink">{l.privacyAiTitle}</h2>
            <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
              {l.privacyAiBody}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg font-bold text-ink">
              {l.privacyDeleteTitle}
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
              {l.privacyDeleteBody}
            </p>
          </div>

          <div className="flex flex-col gap-1.5 border-t border-ink/12 pt-4">
            <h2 className="text-lg font-bold text-ink">{l.privacyDpdpTitle}</h2>
            <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
              {l.privacyDpdpBody}
            </p>
          </div>
        </Glass>
      </div>

      <LandingFooter />
    </div>
  );
}
