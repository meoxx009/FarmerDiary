"use client";

import * as React from "react";
import Link from "next/link";
import { MapPin, Sprout, WifiOff } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { useHomeDashboard } from "@/hooks/use-home-dashboard";
import { listCrops } from "@/lib/data/crops";
import { useAppStore } from "@/stores/app-store";
import { AIDisclaimer } from "@/components/ui/ai-disclaimer";
import { Chip } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { CropCombobox } from "@/components/ui/crop-combobox";
import { Glass } from "@/components/ui/glass";
import { HeadlineDot } from "@/components/ui/headline-dot";
import { EmptyState, ErrorRetry, SkeletonCard } from "@/components/ui/states";
import { Reveal } from "@/components/motion";
import { AskChatTile } from "./ask-chat-tile";
import { DecisionCard } from "./decision-card";
import { LatestPriceTile } from "./latest-price-tile";
import { QuickActionsGrid } from "./quick-actions-grid";
import { SeasonSnapshot } from "./season-snapshot";
import { SeasonStrip } from "./season-strip";
import { WeatherStrip } from "./weather-strip";

export function HomeDashboard() {
  const { locale, t } = useI18n();
  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);
  const activeCropId = useAppStore((s) => s.crop);
  const setCrop = useAppStore((s) => s.setCrop);

  const needsLocation = !stateCode || !districtCode;
  const allCrops = listCrops();
  const quickCrops = React.useMemo(() => {
    const base = allCrops.slice(0, 5);
    if (base.some((c) => c.id === activeCropId)) return base;
    const active = allCrops.find((c) => c.id === activeCropId);
    return active ? [active, ...base.slice(0, 4)] : base;
  }, [allCrops, activeCropId]);
  const { status, data, isCachedOffline, retry } = useHomeDashboard();

  return (
    <div className="flex flex-col gap-5">
      {/* SSR Hero Header for immediate orientation and fast LCP */}
      <Glass variant="frost" diaryLines className="p-5 sm:p-6">
        <p className="eyebrow">{t.routes.home.eyebrow}</p>
        <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          <HeadlineDot text={t.routes.home.title} dotSize="lg" />
        </h1>
        <p className="mt-2 max-w-2xl text-base text-ink-muted">
          {t.landingPage.hero.subline}
        </p>
      </Glass>

      {/* Location setup banner if skipped/unset */}
      {needsLocation && (
        <Glass
          variant="blue"
          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
        >
          <div className="flex items-center gap-2.5">
            <MapPin
              className="h-4 w-4 shrink-0 text-warn"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-ink">
              {t.homeBanner.missingLocation}
            </p>
          </div>
          <Button variant="primary" size="sm" asChild>
            <Link href="/start?step=2">{t.homeBanner.setLocationCta}</Link>
          </Button>
        </Glass>
      )}

      {/* Crop selector strip + Offline cached tag */}
      <Glass
        variant="clear"
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="eyebrow mr-1">{t.homeDashboard.cropBarLabel}</span>
          {quickCrops.map((crop) => (
            <Chip
              key={crop.id}
              selected={activeCropId === crop.id}
              onClick={() => setCrop(crop.id)}
            >
              {locale === "hi" ? crop.nameHi : crop.nameEn}
            </Chip>
          ))}
          <CropCombobox
            ariaLabel={t.homeDashboard.cropBarLabel}
            value={activeCropId}
            onChange={(val) => {
              if (val) setCrop(val);
            }}
            className="w-full sm:w-[240px]"
          />
        </div>

        {isCachedOffline && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white/80 px-3 py-1 text-xs font-semibold text-ink">
            <WifiOff
              className="h-3.5 w-3.5 text-warn"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{t.homeDashboard.cachedTag}</span>
          </span>
        )}
      </Glass>

      {/* Season calendar strip */}
      <SeasonStrip />

      {/* Loading State */}
      {status === "loading" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <SkeletonCard className="min-h-[260px] lg:col-span-7" />
          <SkeletonCard className="min-h-[260px] lg:col-span-5" />
          <SkeletonCard className="min-h-[160px] lg:col-span-6" />
          <SkeletonCard className="min-h-[160px] lg:col-span-6" />
        </div>
      )}

      {/* Error State */}
      {status === "error" && (
        <ErrorRetry
          message={t.homeDashboard.errorText}
          retryLabel={t.homeDashboard.retryBtn}
          onRetry={retry}
        />
      )}

      {/* Empty State */}
      {status === "empty" && (
        <div className="flex flex-col gap-4">
          <EmptyState
            icon={Sprout}
            message={t.homeDashboard.emptyText}
            action={
              <Button variant="secondary" size="sm" showDot={false} onClick={retry}>
                {t.homeDashboard.retryBtn}
              </Button>
            }
          />
          <AIDisclaimer />
        </div>
      )}

      {/* Missing Location Partial Grid */}
      {status === "needs_location" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Reveal staggerIndex={1} className="lg:col-span-6">
            <QuickActionsGrid t={t} />
          </Reveal>
          <Reveal staggerIndex={2} className="lg:col-span-6">
            <AskChatTile t={t} />
          </Reveal>
        </div>
      )}

      {/* Ready Bento Grid */}
      {status === "ready" && data && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <DecisionCard
            key={`${data.crop.id}:${data.latestPrice.mandi}:${data.decision.outcome}`}
            data={data}
            locale={locale}
            t={t}
          />

          <Reveal staggerIndex={1} className="lg:col-span-5">
            <LatestPriceTile
              key={`${data.crop.id}:${data.latestPrice.mandi}`}
              data={data}
              locale={locale}
              t={t}
            />
          </Reveal>

          <Reveal staggerIndex={2} className="lg:col-span-6">
            <WeatherStrip data={data} t={t} />
          </Reveal>

          <Reveal staggerIndex={3} className="lg:col-span-6">
            <QuickActionsGrid t={t} />
          </Reveal>

          <Reveal staggerIndex={4} className="lg:col-span-6">
            <SeasonSnapshot data={data} t={t} />
          </Reveal>

          <Reveal staggerIndex={5} className="lg:col-span-6">
            <AskChatTile t={t} />
          </Reveal>
        </div>
      )}
    </div>
  );
}
