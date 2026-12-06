"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Info, Warehouse as WarehouseIcon } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import {
  filterAndSortWarehouses,
  listWarehouses,
  type WarehouseFilterCriteria,
} from "@/lib/data";
import { db } from "@/lib/dexie";
import type { Warehouse, WarehouseEnquiryRecord } from "@/lib/types";
import { useAppStore } from "@/stores/app-store";
import {
  Button,
  EmptyState,
  ErrorRetry,
  Glass,
  HeadlineDot,
  SkeletonCard,
} from "@/components/ui";
import { WarehouseCard } from "./warehouse-card";
import { WarehouseDetailDrawer } from "./warehouse-detail-drawer";
import { WarehouseFiltersPanel } from "./warehouse-filters";

const DEFAULT_MAX_PRICE = 400;

export function WarehouseDirectory() {
  const { locale, t } = useI18n();
  const wp = t.warehousePage;

  const storeCrop = useAppStore((s) => s.crop);
  const demoMode = useAppStore((s) => s.demoMode);

  const [retryTick, setRetryTick] = React.useState(0);
  const [fetchState, setFetchState] = React.useState<{
    key: string;
    items: ReadonlyArray<Warehouse>;
    enquiries: ReadonlyArray<WarehouseEnquiryRecord>;
    failed: boolean;
  } | null>(null);

  const requestKey = `${demoMode}:${retryTick}`;
  const isLoading = fetchState?.key !== requestKey;

  const [criteria, setCriteria] = React.useState<WarehouseFilterCriteria>({
    district: "all",
    maxPricePerTon: DEFAULT_MAX_PRICE,
    minCapacity: 0,
    wdraOnly: false,
    sortBy: "price_asc",
  });

  const [activeWarehouse, setActiveWarehouse] =
    React.useState<Warehouse | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [rows, enquiries] = await Promise.all([
          listWarehouses({}, "live"),
          db.warehouseEnquiries
            .orderBy("createdAt")
            .reverse()
            .toArray()
            .catch(() => []),
        ]);
        if (!active) return;
        setFetchState({
          key: requestKey,
          items: rows,
          enquiries,
          failed: false,
        });
      } catch {
        if (!active) return;
        setFetchState({
          key: requestKey,
          items: [],
          enquiries: [],
          failed: true,
        });
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [demoMode, requestKey]);

  const allItems = React.useMemo(
    () => fetchState?.items ?? [],
    [fetchState?.items]
  );

  const distinctDistricts = React.useMemo(() => {
    const set = new Set<string>();
    for (const w of allItems) {
      set.add(w.district);
    }
    return Array.from(set);
  }, [allItems]);

  const maxPriceCap = React.useMemo(() => {
    if (allItems.length === 0) return DEFAULT_MAX_PRICE;
    const peak = Math.max(...allItems.map((w) => w.pricePerTon));
    return Math.max(DEFAULT_MAX_PRICE, Math.ceil(peak / 50) * 50);
  }, [allItems]);

  const maxCapacityCap = React.useMemo(() => {
    if (allItems.length === 0) return 4500;
    const peak = Math.max(...allItems.map((w) => w.capacity));
    return Math.max(4000, Math.ceil(peak / 500) * 500);
  }, [allItems]);

  const filteredItems = React.useMemo(
    () => filterAndSortWarehouses(allItems, criteria),
    [allItems, criteria]
  );

  const resetFilters = () => {
    setCriteria({
      district: "all",
      maxPricePerTon: maxPriceCap,
      minCapacity: 0,
      wdraOnly: false,
      sortBy: "price_asc",
    });
  };

  const handleEnquirySubmitted = (record: WarehouseEnquiryRecord) => {
    setFetchState((prev) =>
      prev
        ? { ...prev, enquiries: [record, ...prev.enquiries] }
        : prev
    );
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(wp.enquirySavedToast);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 5500);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <Glass variant="frost" diaryLines className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">{wp.eyebrow}</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
              <HeadlineDot text={wp.title} dotSize="lg" />
            </h1>
            <p className="mt-2 max-w-2xl text-base text-ink-muted">
              {wp.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/advice"
              className="inline-flex min-h-[44px] items-center rounded-full border border-ink/15 bg-white/80 px-4 py-2 text-xs font-semibold text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {wp.adviceLinkLabel}
            </Link>
            <span className="inline-flex items-center rounded-full border border-ink/15 bg-blue-soft/80 px-3 py-1 text-xs font-semibold text-ink">
              {wp.listOnlyTag}
            </span>
          </div>
        </div>

        <p className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-ink/15 bg-white/75 px-3.5 py-2 text-xs font-semibold text-ink">
          <Info className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.6} />
          <span>{wp.directoryOnlyNotice}</span>
        </p>
      </Glass>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <SkeletonCard className="min-h-[240px]" />
          <SkeletonCard className="min-h-[240px]" />
        </div>
      ) : fetchState?.failed ? (
        <ErrorRetry
          message={wp.errorLoadMessage}
          retryLabel={wp.retryBtn}
          onRetry={() => setRetryTick((n) => n + 1)}
        />
      ) : allItems.length === 0 ? (
        <Glass variant="frost" className="p-6">
          <EmptyState icon={WarehouseIcon} message={wp.emptyLiveMessage} />
        </Glass>
      ) : (
        <>
          <WarehouseFiltersPanel
            t={t}
            locale={locale}
            districts={distinctDistricts}
            criteria={criteria}
            maxPriceCap={maxPriceCap}
            maxCapacityCap={maxCapacityCap}
            onChange={setCriteria}
            onReset={resetFilters}
          />

          {filteredItems.length === 0 ? (
            <Glass variant="frost" className="p-6">
              <EmptyState
                icon={WarehouseIcon}
                message={wp.emptyFilterMessage}
                action={
                  <Button type="button" variant="primary" onClick={resetFilters}>
                    {wp.resetFiltersBtn}
                  </Button>
                }
              />
            </Glass>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredItems.map((wh) => (
                <WarehouseCard
                  key={wh.id}
                  t={t}
                  locale={locale}
                  warehouse={wh}
                  onSelect={setActiveWarehouse}
                />
              ))}
            </div>
          )}

          {/* Local saved enquiries summary */}
          {fetchState.enquiries.length > 0 && (
            <Glass variant="clear" className="p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-ink">
                {wp.savedEnquiriesTitle}
              </h2>
              <ul className="mt-3 flex flex-col gap-2">
                {fetchState.enquiries.slice(0, 5).map((enq) => (
                  <li
                    key={enq.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink/12 bg-white/70 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-bold text-ink">
                        {enq.warehouseName}
                      </span>
                      <span className="ml-2 text-ink-muted">
                        • {enq.name} ({enq.crop}, {enq.quantityQtl} qtl,{" "}
                        {enq.durationMonths}m)
                      </span>
                    </div>
                    <span className="rounded-full border border-ink/15 bg-blue-soft/75 px-2.5 py-0.5 text-xs font-semibold text-ink">
                      {enq.phone}
                    </span>
                  </li>
                ))}
              </ul>
            </Glass>
          )}
        </>
      )}

      <WarehouseDetailDrawer
        key={activeWarehouse?.id ?? "closed"}
        t={t}
        locale={locale}
        warehouse={activeWarehouse}
        defaultCropId={storeCrop}
        onClose={() => setActiveWarehouse(null)}
        onEnquirySubmitted={handleEnquirySubmitted}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 glass-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg lg:bottom-8"
        >
          <Check className="h-4 w-4 text-lime" strokeWidth={2} />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
