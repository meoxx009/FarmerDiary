"use client";

import * as React from "react";
import {
  Apple,
  Check,
  CircleDot,
  Search,
  Sprout,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import { getCropCatalogue } from "@/lib/data";
import { searchAndRankItems } from "@/lib/search/combobox-search";
import { getCropsInSeason } from "@/lib/season";
import type { CropCategory } from "@/lib/types";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/lib/utils";
import { Glass, Input } from "@/components/ui";

const CROP_ICONS: Record<string, LucideIcon> = {
  wheat: Wheat,
  paddy: Wheat,
  rice: Wheat,
  soybean: Sprout,
  onion: CircleDot,
  tomato: Apple,
  potato: Sprout,
};

const ONBOARD_CATEGORIES: ReadonlyArray<CropCategory> = [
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

export function StepCrop() {
  const { locale, t } = useI18n();
  const ob = t.onboarding;
  const cb = t.combobox;
  const { season } = useToday();

  const selectedCrop = useAppStore((s) => s.crop);
  const setCrop = useAppStore((s) => s.setCrop);

  const [query, setQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");

  const crops = getCropCatalogue();
  const inSeasonSet = React.useMemo(
    () => new Set(getCropsInSeason(season.id)),
    [season.id]
  );

  const filtered = React.useMemo(() => {
    const byCat =
      categoryFilter === "all"
        ? crops
        : categoryFilter === "in_season"
          ? crops.filter((c) => inSeasonSet.has(c.id))
          : crops.filter((c) => c.category === categoryFilter);

    const searchable = byCat.map((c) => ({
      value: c.id,
      label: locale === "hi" ? c.nameHi : c.nameEn,
      secondaryLabel: locale === "hi" ? c.nameEn : c.nameHi,
      aliases: [c.id, c.agmarknetName, ...c.aliases],
      crop: c,
    }));

    return searchAndRankItems(searchable, query).map((item) => item.crop);
  }, [crops, categoryFilter, inSeasonSet, locale, query]);

  const filterChips = [
    { id: "all", label: cb.allCategories },
    { id: "in_season", label: cb.inSeasonTag },
    ...ONBOARD_CATEGORIES.map((cat) => ({
      id: cat,
      label: cb.categories[cat],
    })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-2xl font-extrabold text-ink">
          {ob.step3Title}
        </h2>
        <p className="text-base text-ink-muted">{ob.step3Sub}</p>
      </div>

      <div className="relative max-w-md">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
          strokeWidth={1.5}
        />
        <Input
          aria-label={ob.cropSearchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={ob.cropSearchPlaceholder}
          className="pl-10"
        />
      </div>

      {/* Category filter chips */}
      <div className="flex flex-wrap gap-1.5">
        {filterChips.map((chip) => {
          const active = categoryFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setCategoryFilter(chip.id)}
              className={cn(
                "min-h-[36px] cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                active
                  ? "border-ink/25 bg-blue text-ink"
                  : "border-ink/12 bg-white/75 text-ink-muted hover:bg-blue-soft/60 hover:text-ink"
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-ink-muted">{ob.noResults}</p>
      ) : (
        <div
          role="radiogroup"
          aria-label={ob.step3Title}
          className="grid max-h-[360px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3"
        >
          {filtered.map((crop) => {
            const Icon = CROP_ICONS[crop.id] ?? Sprout;
            const isSelected = selectedCrop === crop.id;
            const displayName = locale === "hi" ? crop.nameHi : crop.nameEn;
            const subName = locale === "hi" ? crop.nameEn : crop.nameHi;

            return (
              <button
                key={crop.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setCrop(crop.id)}
                className="cursor-pointer rounded-[24px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory"
              >
                <Glass
                  variant={isSelected ? "blue" : "clear"}
                  className={cn(
                    "flex min-h-[112px] flex-col justify-between gap-2.5 p-4 transition-colors",
                    isSelected && "border-ink/30"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/12 bg-white/75">
                      <Icon className="h-4 w-4 text-ink" strokeWidth={1.5} />
                    </span>

                    <div className="flex items-center gap-1.5">
                      {inSeasonSet.has(crop.id) && (
                        <span className="rounded-full border border-ink/15 bg-blue-soft px-2 py-0.5 text-[10px] font-bold text-ink">
                          {cb.inSeasonTag}
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex h-6 w-6 items-center justify-center rounded-full border transition-colors",
                          isSelected
                            ? "border-ink/35 bg-lime text-ink"
                            : "border-ink/20 bg-white/65 text-transparent"
                        )}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={2} />
                      </span>
                    </div>
                  </div>

                  <div>
                    <p className="font-display text-base font-extrabold text-ink">
                      {displayName}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {subName} · {cb.categories[crop.category]}
                    </p>
                  </div>
                </Glass>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
