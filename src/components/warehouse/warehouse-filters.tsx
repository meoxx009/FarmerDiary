"use client";

import * as React from "react";
import { RotateCcw, ShieldCheck } from "lucide-react";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import {
  INDIAN_LOCATIONS,
  type WarehouseFilterCriteria,
  type WarehouseSortOption,
} from "@/lib/data";
import { cn } from "@/lib/utils";
import { Button, Chip, Glass, Label, SearchCombobox } from "@/components/ui";

export interface WarehouseFiltersPanelProps {
  t: TranslationDictionary;
  locale: Locale;
  districts: ReadonlyArray<string>;
  criteria: WarehouseFilterCriteria;
  maxPriceCap: number;
  maxCapacityCap: number;
  onChange: (next: WarehouseFilterCriteria) => void;
  onReset: () => void;
}

function getDistrictDisplayName(code: string, locale: Locale): string {
  for (const st of INDIAN_LOCATIONS) {
    const found = st.districts.find(
      (d) => d.code.toLowerCase() === code.toLowerCase()
    );
    if (found) {
      return locale === "hi" ? found.nameHi : found.nameEn;
    }
  }
  return code.charAt(0).toUpperCase() + code.slice(1);
}

export function WarehouseFiltersPanel({
  t,
  locale,
  districts,
  criteria,
  maxPriceCap,
  maxCapacityCap,
  onChange,
  onReset,
}: WarehouseFiltersPanelProps) {
  const wp = t.warehousePage;

  const sortOptions: ReadonlyArray<{ id: WarehouseSortOption; label: string }> = [
    { id: "price_asc", label: wp.sortPriceAsc },
    { id: "capacity_desc", label: wp.sortCapacityDesc },
  ];

  return (
    <Glass variant="frost" className="flex flex-col gap-5 p-5 sm:p-6">
      {/* City / District SearchCombobox + WDRA chip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
        <div className="flex flex-col gap-1.5">
          <Label>{wp.filterDistrictLabel}</Label>
          <SearchCombobox
            ariaLabel={wp.filterDistrictLabel}
            placeholder={wp.allDistricts}
            searchPlaceholder={t.combobox.searchPlaceholder}
            emptyText={t.combobox.emptyText}
            allowNone
            noneLabel={wp.allDistricts}
            value={criteria.district === "all" ? null : criteria.district}
            onChange={(val) =>
              onChange({ ...criteria, district: val ?? "all" })
            }
            items={districts.map((dist) => ({
              value: dist,
              label: getDistrictDisplayName(dist, locale),
              aliases: [dist],
            }))}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Chip
            selected={criteria.wdraOnly}
            onClick={() => onChange({ ...criteria, wdraOnly: !criteria.wdraOnly })}
            className="gap-1.5"
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
            <span>{wp.filterWdraOnly}</span>
          </Chip>
        </div>
      </div>

      {/* Sliders: Price/ton & Capacity */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2 rounded-2xl border border-ink/12 bg-white/60 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="wh-price-slider" className="text-xs uppercase">
              {wp.filterPriceLabel}
            </Label>
            <span className="font-display text-sm font-extrabold tabular-nums text-ink">
              ≤ ₹{criteria.maxPricePerTon.toLocaleString("en-IN")}
            </span>
          </div>
          <input
            id="wh-price-slider"
            type="range"
            min={100}
            max={maxPriceCap}
            step={10}
            value={criteria.maxPricePerTon}
            onChange={(e) =>
              onChange({
                ...criteria,
                maxPricePerTon: Number(e.target.value),
              })
            }
            className="h-8 w-full cursor-pointer accent-[#08090B]"
          />
        </div>

        <div className="flex flex-col gap-2 rounded-2xl border border-ink/12 bg-white/60 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="wh-cap-slider" className="text-xs uppercase">
              {wp.filterCapacityLabel}
            </Label>
            <span className="font-display text-sm font-extrabold tabular-nums text-ink">
              ≥ {criteria.minCapacity.toLocaleString("en-IN")} {wp.capacityUnit}
            </span>
          </div>
          <input
            id="wh-cap-slider"
            type="range"
            min={0}
            max={maxCapacityCap}
            step={200}
            value={criteria.minCapacity}
            onChange={(e) =>
              onChange({
                ...criteria,
                minCapacity: Number(e.target.value),
              })
            }
            className="h-8 w-full cursor-pointer accent-[#08090B]"
          />
        </div>
      </div>

      {/* Sort chips + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wider uppercase text-ink-muted">
            {wp.sortLabel}:
          </span>
          {sortOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ ...criteria, sortBy: opt.id })}
              className={cn(
                "min-h-[44px] cursor-pointer rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                criteria.sortBy === opt.id
                  ? "border-ink bg-blue text-ink"
                  : "border-ink/15 bg-white/70 text-ink-muted hover:text-ink"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onReset}
          className="text-xs"
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.5} />
          <span>{wp.resetFiltersBtn}</span>
        </Button>
      </div>
    </Glass>
  );
}
