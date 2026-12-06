"use client";

import * as React from "react";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import { getCropCatalogue } from "@/lib/data";
import { getCropsInSeason } from "@/lib/season";
import type { Crop, CropCategory } from "@/lib/types";
import { SearchCombobox, type SearchComboboxItem } from "./search-combobox";

export interface CropComboboxProps {
  value: string | null;
  onChange: (cropId: string | null, crop: Crop | null) => void;
  allowNone?: boolean;
  noneLabel?: string;
  ariaLabel?: string;
  testId?: string;
  className?: string;
}

const CATEGORY_ORDER: ReadonlyArray<CropCategory> = [
  "cereal",
  "pulse",
  "oilseed",
  "vegetable",
  "fruit",
  "spice",
  "fibre",
  "flower",
  "plantation",
  "other",
];

export function CropCombobox({
  value,
  onChange,
  allowNone = false,
  noneLabel,
  ariaLabel,
  testId,
  className,
}: CropComboboxProps) {
  const { locale, t } = useI18n();
  const cb = t.combobox;
  const { season } = useToday();

  const catalogue = getCropCatalogue();
  const inSeasonSet = React.useMemo(
    () => new Set(getCropsInSeason(season.id)),
    [season.id]
  );

  const items = React.useMemo<ReadonlyArray<SearchComboboxItem<Crop>>>(
    () =>
      catalogue.map((crop) => {
        const primary = locale === "hi" ? crop.nameHi : crop.nameEn;
        const secondary = locale === "hi" ? crop.nameEn : crop.nameHi;
        return {
          value: crop.id,
          label: primary,
          secondaryLabel: secondary,
          aliases: [
            crop.id,
            crop.agmarknetName,
            ...crop.aliases,
            crop.nameEn,
            crop.nameHi,
          ],
          category: crop.category,
          groupId: crop.category,
          inSeason: inSeasonSet.has(crop.id),
          meta: crop,
        };
      }),
    [catalogue, locale, inSeasonSet]
  );

  const groups = React.useMemo(
    () =>
      CATEGORY_ORDER.map((cat) => ({
        id: cat,
        label: cb.categories[cat],
      })),
    [cb.categories]
  );

  const categoryChips = React.useMemo(
    () => [
      { id: "all", label: cb.allCategories },
      { id: "in_season", label: cb.inSeasonTag },
      ...CATEGORY_ORDER.map((cat) => ({
        id: cat,
        label: cb.categories[cat],
      })),
    ],
    [cb.allCategories, cb.categories, cb.inSeasonTag]
  );

  return (
    <SearchCombobox<Crop>
      items={items}
      groups={groups}
      value={value}
      onChange={(nextVal, item) => onChange(nextVal, item?.meta ?? null)}
      placeholder={cb.selectCropPlaceholder}
      searchPlaceholder={cb.searchCropPlaceholder}
      allowNone={allowNone}
      noneLabel={noneLabel ?? cb.noneLabel}
      emptyText={cb.emptyText}
      recentStorageKey="farmerdiary-recent-crops"
      recentLabel={cb.recentGroup}
      inSeasonGroupLabel={cb.inSeasonGroup}
      categoryChips={categoryChips}
      ariaLabel={ariaLabel ?? cb.selectCropPlaceholder}
      clearAriaLabel={cb.clearAria}
      testId={testId}
      className={className}
      renderItem={(item, { highlightedLabel }) => {
        const crop = item.meta;
        if (!crop) return highlightedLabel;
        return (
          <div className="flex flex-col gap-1 py-0.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate font-semibold text-ink">{highlightedLabel}</p>
              <p className="shrink-0 text-xs text-ink-muted">
                {item.secondaryLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {item.inSeason && (
                <span className="rounded-full border border-ink/15 bg-blue-soft px-2 py-0.5 text-[10px] font-bold text-ink">
                  {cb.inSeasonTag}
                </span>
              )}
              <span className="rounded-full border border-ink/12 bg-white px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                {cb.categories[crop.category]}
              </span>
              {crop.storable === null && (
                <span className="rounded-full border border-warn/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-warn">
                  {cb.notVerifiedTag}
                </span>
              )}
            </div>
          </div>
        );
      }}
    />
  );
}
