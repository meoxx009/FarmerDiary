"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { TrendingUp, WifiOff } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { usePricesData } from "@/hooks/use-prices-data";
import { useToday } from "@/hooks/use-today";
import { getDistricts, getStates } from "@/lib/data/locations";
import { getMandis } from "@/lib/data/mandis";
import { formatDateForLocale } from "@/lib/season";
import { useAppStore } from "@/stores/app-store";
import { CropCombobox } from "@/components/ui/crop-combobox";
import { EmptyState, ErrorRetry, SkeletonCard } from "@/components/ui/states";
import { Glass } from "@/components/ui/glass";
import { HeadlineDot } from "@/components/ui/headline-dot";
import { Label } from "@/components/ui/input";
import { SearchCombobox } from "@/components/ui/search-combobox";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { GovtMandiTab } from "./govt-mandi-tab";

const MspTab = dynamic(
  () => import("./msp-tab").then((m) => m.MspTab),
  { ssr: false }
);
const PrivateOffersTab = dynamic(
  () => import("./private-offers-tab").then((m) => m.PrivateOffersTab),
  { ssr: false }
);

type PricesTab = "govt" | "msp" | "private";

export function PricesView() {
  const { locale, t } = useI18n();
  const pr = t.pricesPage;
  const su = t.seasonUi;
  const prefersReduced = useReducedMotion();
  const { today } = useToday();
  const asOfLabel = `${su.asOfPrefix} ${formatDateForLocale(today, locale, "full")}${su.asOfSuffix ? ` ${su.asOfSuffix}` : ""}`;

  const cropId = useAppStore((s) => s.crop);
  const setCrop = useAppStore((s) => s.setCrop);

  const [selectedState, setSelectedState] = React.useState<string | null>(null);
  const [selectedDistrict, setSelectedDistrict] = React.useState<string | null>(null);
  const [selectedMandiId, setSelectedMandiId] = React.useState("bhopal");
  const [activeTab, setActiveTab] = React.useState<PricesTab>("govt");

  const { status, data, isCachedOffline, retry } = usePricesData(selectedMandiId);

  const stateList = getStates();
  const districtList = React.useMemo(
    () => getDistricts(selectedState ?? ""),
    [selectedState]
  );
  const mandiList = React.useMemo(() => {
    const filtered = getMandis(selectedState ?? undefined, selectedDistrict ?? undefined);
    if (filtered.length > 0) return filtered;
    return data?.availableMandis ?? getMandis();
  }, [selectedState, selectedDistrict, data?.availableMandis]);

  return (
    <div className="flex flex-col gap-6">
      {/* Header + Selectors + Tabs */}
      <Glass variant="frost" diaryLines className="flex flex-col gap-5 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">{pr.eyebrow}</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
              <HeadlineDot text={pr.title} dotSize="lg" />
            </h1>
            <p className="mt-1.5 text-xs font-semibold text-ink-muted">
              {asOfLabel}
            </p>
          </div>

          {isCachedOffline && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white/80 px-3 py-1 text-xs font-semibold text-ink">
              <WifiOff className="h-3.5 w-3.5 text-warn" strokeWidth={1.5} />
              <span>{pr.cachedTag}</span>
            </span>
          )}
        </div>

        {/* Crop & Location/Mandi Selectors */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <Label>{pr.cropLabel}</Label>
            <CropCombobox
              ariaLabel={pr.cropLabel}
              value={cropId}
              onChange={(val) => {
                if (val) setCrop(val);
              }}
              testId="prices-crop-combobox"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{t.location.stateLabel}</Label>
            <SearchCombobox
              ariaLabel={t.location.stateLabel}
              placeholder={t.combobox.statePlaceholder}
              searchPlaceholder={t.combobox.searchPlaceholder}
              emptyText={t.combobox.emptyText}
              allowNone
              noneLabel={t.combobox.allCategories}
              value={selectedState}
              onChange={(val) => {
                setSelectedState(val);
                setSelectedDistrict(null);
                const firstMandi = getMandis(val ?? undefined)[0];
                if (firstMandi) setSelectedMandiId(firstMandi.id);
              }}
              items={stateList.map((s) => ({
                value: s.code,
                label: locale === "hi" ? s.nameHi : s.nameEn,
                secondaryLabel: locale === "hi" ? s.nameEn : s.nameHi,
                aliases: [s.code],
              }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{t.location.districtLabel}</Label>
            <SearchCombobox
              ariaLabel={t.location.districtLabel}
              placeholder={t.combobox.districtPlaceholder}
              searchPlaceholder={t.combobox.searchPlaceholder}
              emptyText={t.combobox.emptyText}
              allowNone
              noneLabel={t.combobox.allDistrictsLabel}
              value={selectedDistrict}
              onChange={(val) => {
                setSelectedDistrict(val);
                const firstMandi = getMandis(selectedState ?? undefined, val ?? undefined)[0];
                if (firstMandi) setSelectedMandiId(firstMandi.id);
              }}
              items={districtList.map((d) => ({
                value: d.code,
                label: locale === "hi" ? d.nameHi : d.nameEn,
                secondaryLabel: locale === "hi" ? d.nameEn : d.nameHi,
                aliases: [d.code],
              }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{pr.mandiLabel}</Label>
            <SearchCombobox
              ariaLabel={pr.mandiLabel}
              placeholder={t.combobox.mandiPlaceholder}
              searchPlaceholder={t.combobox.searchPlaceholder}
              emptyText={t.combobox.emptyText}
              value={data?.activeMandi.id ?? selectedMandiId}
              onChange={(val) => {
                if (val) setSelectedMandiId(val);
              }}
              items={mandiList.map((m) => ({
                value: m.id,
                label: locale === "hi" ? m.nameHi : m.nameEn,
                secondaryLabel: locale === "hi" ? m.nameEn : m.nameHi,
                aliases: [m.id, m.district, m.state],
              }))}
            />
          </div>
        </div>

        {/* Sliding Glass Tabs */}
        <SegmentedControl
          layoutId="prices-main-tabs"
          ariaLabel={pr.eyebrow}
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: "govt", label: pr.tabs.govt },
            { value: "msp", label: pr.tabs.msp },
            { value: "private", label: pr.tabs.privateBoard },
          ]}
        />
      </Glass>

      {/* States */}
      {status === "loading" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <SkeletonCard className="min-h-[260px] lg:col-span-5" />
          <SkeletonCard className="min-h-[260px] lg:col-span-7" />
        </div>
      )}

      {status === "error" && (
        <ErrorRetry
          message={pr.errorText}
          retryLabel={pr.retryBtn}
          onRetry={retry}
        />
      )}

      {status === "empty" && (
        <EmptyState icon={TrendingUp} message={pr.emptyText} />
      )}

      {status === "ready" && data && (
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: prefersReduced ? 0 : 0.2 }}
          >
            {activeTab === "govt" && (
              <GovtMandiTab data={data} locale={locale} t={t} />
            )}
            {activeTab === "msp" && <MspTab data={data} locale={locale} t={t} />}
            {activeTab === "private" && (
              <PrivateOffersTab
                key={data.crop.id}
                data={data}
                locale={locale}
                t={t}
              />
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
