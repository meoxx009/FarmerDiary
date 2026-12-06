"use client";

import * as React from "react";
import { Database, Scale, Smartphone } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { AIDisclaimer } from "@/components/ui/ai-disclaimer";
import { SectionHeader } from "@/components/ui/section-header";

export function HonestByDesignSection() {
  const { locale, t } = useI18n();
  const h = t.landingPage.honest;

  const cards = [
    {
      id: "range",
      Icon: Scale,
      title: h.card1Title,
      desc: h.card1Desc,
    },
    {
      id: "sources",
      Icon: Database,
      title: h.card2Title,
      desc: h.card2Desc,
    },
    {
      id: "device",
      Icon: Smartphone,
      title: h.card3Title,
      desc: h.card3Desc,
    },
  ] as const;

  return (
    <section
      id="honest-by-design"
      aria-labelledby="honest-by-design-heading"
      className="landing-section w-full py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 sm:px-6">
        <SectionHeader
          eyebrow={h.eyebrow}
          title={h.title}
          headingId="honest-by-design-heading"
          align="left"
        />

        {/* 3 compact honesty cards with line icons */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {cards.map(({ id, Icon, title, desc }) => (
            <div
              key={id}
              data-testid={`honest-card-${id}`}
              className="glass-solid-frost flex flex-col gap-3 rounded-[24px] p-5 sm:p-6"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-blue bg-blue-soft/85 text-ink">
                <Icon className="h-4 w-4 text-ink" strokeWidth={1.65} aria-hidden="true" />
              </span>
              <h3 className="text-base leading-snug font-bold text-ink">
                {title}
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">{desc}</p>
            </div>
          ))}
        </div>

        {/* ONLY full disclaimer on the landing page */}
        <div className="flex flex-col gap-3">
          <AIDisclaimer
            showPrefix={false}
            hindiSubline={locale === "hi" ? h.hindiDisclaimer : undefined}
          />
          <p
            data-testid="honest-not-yet-line"
            className="text-sm text-ink-muted"
          >
            {h.notYetLine}
          </p>
        </div>
      </div>
    </section>
  );
}
