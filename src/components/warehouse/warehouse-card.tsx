"use client";

import * as React from "react";
import { ArrowRight, MapPin, Warehouse as WarehouseIcon } from "lucide-react";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import { INDIAN_LOCATIONS, storageCostPerQuintal } from "@/lib/data";
import type { Warehouse } from "@/lib/types";
import {
  Button,
  DemoDataChip,
  Glass,
  LastUpdated,
  VerifiedBadge,
} from "@/components/ui";

export interface WarehouseCardProps {
  t: TranslationDictionary;
  locale: Locale;
  warehouse: Warehouse;
  onSelect: (warehouse: Warehouse) => void;
}

function getLocationLabel(
  stateCode: string,
  districtCode: string,
  locale: Locale
): string {
  const st = INDIAN_LOCATIONS.find(
    (s) => s.code.toLowerCase() === stateCode.toLowerCase()
  );
  const dt = st?.districts.find(
    (d) => d.code.toLowerCase() === districtCode.toLowerCase()
  );
  if (st && dt) {
    return locale === "hi"
      ? `${dt.nameHi}, ${st.nameHi}`
      : `${dt.nameEn}, ${st.nameEn}`;
  }
  return `${districtCode}, ${stateCode.toUpperCase()}`;
}

export function WarehouseCard({
  t,
  locale,
  warehouse,
  onSelect,
}: WarehouseCardProps) {
  const wp = t.warehousePage;
  const perQuintal = storageCostPerQuintal(warehouse.pricePerTon);
  const locationText = getLocationLabel(
    warehouse.state,
    warehouse.district,
    locale
  );
  const typeLabel = warehouse.type === "cold" ? wp.typeCold : wp.typeDry;

  return (
    <Glass
      variant="frost"
      sheen
      className="flex h-full flex-col justify-between gap-4 p-5 transition-transform duration-200 hover:-translate-y-0.5 sm:p-6"
    >
      <div className="flex flex-col gap-3">
        {/* Top badges */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-blue-soft/80 px-2.5 py-0.5 text-xs font-semibold text-ink">
            <WarehouseIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{typeLabel}</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {warehouse.wdraRegistered === true && (
              <VerifiedBadge label={wp.wdraTag} />
            )}
            {warehouse.demo && <DemoDataChip label={t.foundation.demoChip} />}
          </div>
        </div>

        {/* Name + Location */}
        <div>
          <h2 className="font-display text-lg font-extrabold text-ink sm:text-xl">
            {warehouse.name}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-muted">
            <MapPin className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.5} />
            <span>{locationText}</span>
          </p>
        </div>

        {/* Capacity + Pricing metrics */}
        <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-ink/10 bg-white/60 p-3.5 sm:grid-cols-4">
          <div>
            <p className="text-[11px] font-semibold uppercase text-ink-muted">
              {wp.capacityLabel}
            </p>
            <p className="mt-0.5 font-display text-base font-bold tabular-nums text-ink">
              {warehouse.capacity.toLocaleString("en-IN")} {wp.capacityUnit}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-ink-muted">
              {wp.pricePerTonLabel}
            </p>
            <p className="mt-0.5 font-display text-base font-bold tabular-nums text-ink">
              ₹{warehouse.pricePerTon.toLocaleString("en-IN")}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-ink-muted">
              {wp.pricePerMonthLabel}
            </p>
            <p className="mt-0.5 font-display text-base font-bold tabular-nums text-ink">
              ₹{warehouse.pricePerMonth.toLocaleString("en-IN")}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-ink-muted">
              {wp.pricePerYearLabel}
            </p>
            <p className="mt-0.5 font-display text-base font-bold tabular-nums text-ink">
              ₹{warehouse.pricePerYear.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        {/* Per-quintal storage cost helper */}
        <p className="rounded-xl border border-ink/12 bg-blue-soft/45 px-3 py-2 text-xs font-semibold text-ink">
          {wp.perQuintalHelper.replace("{rate}", String(perQuintal))}
        </p>
      </div>

      {/* Source + Updated + Open Drawer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-3">
        <div className="flex flex-col gap-1">
          <p className="text-xs text-ink-muted">
            {wp.sourcePrefix} {warehouse.source}
          </p>
          <LastUpdated
            prefix={t.foundation.lastUpdatedPrefix}
            timestamp={warehouse.fetchedAt}
          />
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => onSelect(warehouse)}
        >
          <span>{wp.openDetailsBtn}</span>
          <ArrowRight className="ml-1.5 h-4 w-4" strokeWidth={1.5} />
        </Button>
      </div>
    </Glass>
  );
}
