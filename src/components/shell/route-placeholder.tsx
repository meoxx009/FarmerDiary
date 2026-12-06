"use client";

import Link from "next/link";
import {
  BookOpen,
  Calculator,
  CloudSun,
  Compass,
  Home,
  Leaf,
  MessageCircle,
  Sparkles,
  Sprout,
  TrendingUp,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import type { TranslationDictionary } from "@/i18n/types";
import { Button, EmptyState, Glass, HeadlineDot } from "@/components/ui";
import { AIFooterSlot } from "./ai-footer-slot";

type RouteKey = keyof TranslationDictionary["routes"];

const ROUTE_ICONS: Record<RouteKey, LucideIcon> = {
  landing: Sprout,
  start: Sparkles,
  home: Home,
  prices: TrendingUp,
  profit: Calculator,
  diary: BookOpen,
  advice: Compass,
  disease: Leaf,
  warehouse: Warehouse,
  weather: CloudSun,
  chat: MessageCircle,
};

export interface RoutePlaceholderProps {
  routeKey: RouteKey;
  showAIFooter?: boolean;
  ctaHref?: string;
}

export function RoutePlaceholder({
  routeKey,
  showAIFooter = false,
  ctaHref,
}: RoutePlaceholderProps) {
  const { t } = useI18n();
  const routeCopy = t.routes[routeKey];
  const Icon = ROUTE_ICONS[routeKey];
  const ctaLabel =
    "cta" in routeCopy ? (routeCopy as { cta: string }).cta : undefined;

  return (
    <div className="flex flex-col gap-6">
      <Glass variant="frost" diaryLines className="flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <p className="eyebrow">{routeCopy.eyebrow}</p>
          <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
            <HeadlineDot text={routeCopy.title} dotSize="lg" />
          </h1>
        </div>

        <EmptyState
          icon={Icon}
          message={routeCopy.empty}
          action={
            ctaHref && ctaLabel ? (
              <Button variant="primary" asChild className="mt-2">
                <Link href={ctaHref}>{ctaLabel}</Link>
              </Button>
            ) : undefined
          }
        />
      </Glass>

      {showAIFooter && <AIFooterSlot />}
    </div>
  );
}
