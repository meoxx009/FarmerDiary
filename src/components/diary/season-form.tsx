"use client";

import * as React from "react";
import { useToday } from "@/hooks/use-today";
import type { Locale } from "@/i18n";
import type { TranslationDictionary } from "@/i18n/types";
import { getSeasonYearSpan } from "@/lib/season";
import type { Crop, Season, SeasonType } from "@/lib/types";
import { Button, CropCombobox, Glass, Input, Label, SelectField } from "@/components/ui";

export interface SeasonFormProps {
  t: TranslationDictionary;
  locale: Locale;
  crops: ReadonlyArray<Crop>;
  initialSeason?: Season | null;
  defaultCropId: string;
  onSave: (season: Season) => Promise<void> | void;
  onCancel?: () => void;
}

export function SeasonForm({
  t,
  locale,
  crops,
  initialSeason,
  defaultCropId,
  onSave,
  onCancel,
}: SeasonFormProps) {
  const d = t.diaryPage;
  const { today, season: currentSeason } = useToday();
  const isEditing = Boolean(initialSeason);
  const defaultYearSpan = getSeasonYearSpan(currentSeason, today);

  const [name, setName] = React.useState(initialSeason?.name ?? "");
  const [crop, setCrop] = React.useState(
    initialSeason?.crop ?? defaultCropId
  );
  const [customSeasonType, setCustomSeasonType] =
    React.useState<SeasonType | null>(null);
  const [customYear, setCustomYear] = React.useState<string | null>(null);
  const seasonType =
    customSeasonType ?? initialSeason?.seasonType ?? currentSeason.id;
  const year = customYear ?? initialSeason?.year ?? defaultYearSpan;
  const [area, setArea] = React.useState(
    initialSeason?.areaAcres !== undefined
      ? String(initialSeason.areaAcres)
      : "2"
  );
  const [expectedYield, setExpectedYield] = React.useState(
    initialSeason?.expectedYieldQtl !== undefined
      ? String(initialSeason.expectedYieldQtl)
      : ""
  );
  const [saving, setSaving] = React.useState(false);

  const seasonTypeOptions = React.useMemo(
    () => [
      { value: "rabi", label: d.seasonTypes.rabi },
      { value: "kharif", label: d.seasonTypes.kharif },
      { value: "zaid", label: d.seasonTypes.zaid },
    ],
    [d.seasonTypes]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const selectedCrop = crops.find((c) => c.id === crop);
    const cropLabel = selectedCrop
      ? locale === "hi"
        ? selectedCrop.nameHi
        : selectedCrop.nameEn
      : crop;
    const typeLabel = d.seasonTypes[seasonType].split(" ")[0];
    const cleanYear = year.trim() || getSeasonYearSpan(seasonType, today);
    const cleanName =
      name.trim() || `${typeLabel} ${cropLabel} ${cleanYear}`;

    const parsedArea = Number(area);
    const parsedYield = Number(expectedYield);

    const record: Season = {
      id: initialSeason?.id ?? `season-${Date.now()}`,
      name: cleanName,
      crop,
      seasonType,
      year: cleanYear,
      areaAcres:
        area.trim() !== "" && Number.isFinite(parsedArea) && parsedArea > 0
          ? parsedArea
          : undefined,
      expectedYieldQtl:
        expectedYield.trim() !== "" &&
        Number.isFinite(parsedYield) &&
        parsedYield > 0
          ? parsedYield
          : undefined,
      totalSeasonCost: initialSeason?.totalSeasonCost ?? 0,
      createdAt: initialSeason?.createdAt ?? new Date().toISOString(),
    };

    setSaving(true);
    try {
      await onSave(record);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Glass variant="frost" className="p-5 sm:p-6">
      <h2 className="font-display text-lg font-bold text-ink">
        {isEditing ? d.seasonEditTitle : d.seasonFormTitle}
      </h2>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="diary-season-name">{d.seasonNameLabel}</Label>
            <Input
              id="diary-season-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={d.seasonNamePlaceholder}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{d.cropLabel}</Label>
            <CropCombobox
              ariaLabel={d.cropLabel}
              value={crop}
              onChange={(val) => {
                if (val) setCrop(val);
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{d.seasonTypeLabel}</Label>
            <SelectField
              ariaLabel={d.seasonTypeLabel}
              value={seasonType}
              onValueChange={(v) => setCustomSeasonType(v as SeasonType)}
              options={seasonTypeOptions}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="diary-season-year">{d.yearLabel}</Label>
            <Input
              id="diary-season-year"
              type="text"
              value={year}
              onChange={(e) => setCustomYear(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="diary-season-area">{d.areaLabel}</Label>
            <Input
              id="diary-season-area"
              type="number"
              min="0"
              step="0.1"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="diary-season-yield">{d.expectedYieldLabel}</Label>
            <Input
              id="diary-season-yield"
              type="number"
              min="0"
              step="0.5"
              value={expectedYield}
              onChange={(e) => setExpectedYield(e.target.value)}
              placeholder="e.g. 30"
            />
            <p className="text-xs text-ink-muted">{d.expectedYieldHint}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="submit" variant="primary" loading={saving}>
            {isEditing ? d.updateSeasonSave : d.createSeasonSave}
          </Button>
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel}>
              {d.cancelBtn}
            </Button>
          )}
        </div>
      </form>
    </Glass>
  );
}
