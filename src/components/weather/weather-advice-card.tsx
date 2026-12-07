"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Bug,
  Clock,
  Droplets,
  Flame,
  MessageCircle,
  Shovel,
  Snowflake,
  SprayCan,
  Sprout,
  Sun,
  Truck,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import {
  resolveI18nTemplate,
  type FarmAdviceCard,
  type FarmAdviceIconName,
} from "@/lib/weather/advice";
import { Glass } from "@/components/ui";

const CATEGORY_ICONS: Record<FarmAdviceIconName, LucideIcon> = {
  spray: SprayCan,
  fertilizer: Sprout,
  irrigation: Droplets,
  sowing: Sprout,
  field_work: Shovel,
  harvest: Sun,
  frost: Snowflake,
  heat: Flame,
  wind: Wind,
  disease: Bug,
  storage: Truck,
};

export function WeatherAdviceGridCard({
  card,
  dict,
  locale,
  cropLabel,
  updatedClockLabel,
  onBuildChatQuestion,
}: {
  card: FarmAdviceCard;
  dict: TranslationDictionary;
  locale: "hi" | "en";
  cropLabel: string;
  updatedClockLabel: string;
  onBuildChatQuestion: (title: string, card: FarmAdviceCard, cropLabel: string) => string;
}) {
  const w = dict.weatherPage;
  const Icon = CATEGORY_ICONS[card.icon] ?? Sprout;
  const rootRecord = dict as unknown as Record<string, unknown>;
  const title = resolveI18nTemplate(rootRecord, card.titleKey, card.params);
  const reason = resolveI18nTemplate(rootRecord, card.reasonKey, card.params);
  const verdictLabel = w.verdicts[card.verdict];
  const chatQuestion = onBuildChatQuestion(title, card, cropLabel);

  const footerText = w.cardFooterTemplate
    .replace("{version}", card.rulesVersion)
    .replace("{time}", updatedClockLabel);

  return (
    <Glass
      variant="frost"
      data-testid={`advice-card-${card.category}`}
      className="flex h-full flex-col justify-between gap-3 p-5"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
              <Icon className="h-4 w-4 text-ink" strokeWidth={1.6} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold leading-snug text-ink">
                {title}
              </h3>
              {card.isWarning && (
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#CC5500]">
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0 text-[#CC5500]"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <span>{w.warningBadge}</span>
                </p>
              )}
            </div>
          </div>

          <span
            data-testid={`advice-verdict-${card.category}`}
            className="shrink-0 rounded-full border border-ink/15 bg-blue-soft/80 px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase text-ink"
          >
            {verdictLabel}
          </span>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">{reason}</p>

        {card.bestWindow && (
          <div
            data-testid="advice-spray-window"
            className="mt-2.5 inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-ink/12 bg-blue-soft/45 px-2.5 py-1.5 text-xs font-semibold text-ink"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-ink" strokeWidth={1.6} />
            <span>
              {w.bestWindowPrefix} {card.bestWindow.from} – {card.bestWindow.to}
            </span>
          </div>
        )}

        {card.cropNote && (
          <p className="mt-2 rounded-xl border border-ink/10 bg-white/60 px-3 py-2 text-xs leading-relaxed text-ink">
            {locale === "hi" ? card.cropNote.hi : card.cropNote.en}
          </p>
        )}
      </div>

      <div className="mt-1 flex flex-col gap-2 border-t border-ink/10 pt-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/chat?q=${encodeURIComponent(chatQuestion)}`}
            data-testid={`advice-ask-chat-${card.category}`}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-ink/15 bg-blue-soft/65 px-3 py-1 text-xs font-bold text-ink transition hover:bg-blue-soft"
          >
            <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            <span>{w.askInChatBtn}</span>
          </Link>

          {card.actionHref && (
            <Link
              href={card.actionHref}
              className="inline-flex min-h-[32px] items-center text-xs font-bold text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink"
            >
              {w.diseaseLinkBtn}
            </Link>
          )}
        </div>

        <p className="text-[11px] font-medium text-ink-muted" data-testid="advice-card-footer">
          {footerText}
        </p>
      </div>
    </Glass>
  );
}
