"use client";

import * as React from "react";
import { AlertCircle, BookOpen } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { Button, Glass, Input, Label } from "@/components/ui";

export interface SeasonCostFormValues {
  cultivation: string;
  sowing: string;
  harvesting: string;
  fertilizer: string;
  seasonOther: string;
}

export interface SeasonCostCardProps {
  values: SeasonCostFormValues;
  seasonCostTotal: number;
  onFieldChange: (field: keyof SeasonCostFormValues, value: string) => void;
  onImportFromDiary: () => void;
  diaryNotice: string | null;
}

export function SeasonCostCard({
  values,
  seasonCostTotal,
  onFieldChange,
  onImportFromDiary,
  diaryNotice,
}: SeasonCostCardProps) {
  const { t } = useI18n();
  const p = t.profitPage;

  return (
    <Glass variant="frost" className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold text-ink">
          {p.seasonCostsTitle}
        </h2>
        <Button
          type="button"
          variant="secondary"
          onClick={onImportFromDiary}
          data-testid="import-diary-btn"
        >
          <BookOpen className="h-4 w-4" strokeWidth={1.6} />
          <span>{p.importDiaryBtn}</span>
        </Button>
      </div>

      {diaryNotice && (
        <p className="mt-3 rounded-[14px] border border-ink/12 bg-blue-soft/65 px-3 py-2 text-xs font-medium text-ink">
          {diaryNotice}
        </p>
      )}

      {seasonCostTotal === 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-[14px] border border-ink/15 bg-white/75 px-3 py-2.5 text-xs font-medium text-ink">
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-warn"
            strokeWidth={1.6}
          />
          <span>{p.seasonCostZeroNudge}</span>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <Label htmlFor="season-cultivation">{p.cultivationLabel}</Label>
          <Input
            id="season-cultivation"
            data-testid="season-cultivation"
            type="number"
            min="0"
            inputMode="decimal"
            value={values.cultivation}
            onChange={(e) => onFieldChange("cultivation", e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="season-sowing">{p.sowingLabel}</Label>
          <Input
            id="season-sowing"
            data-testid="season-sowing"
            type="number"
            min="0"
            inputMode="decimal"
            value={values.sowing}
            onChange={(e) => onFieldChange("sowing", e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="season-harvesting">{p.harvestingLabel}</Label>
          <Input
            id="season-harvesting"
            data-testid="season-harvesting"
            type="number"
            min="0"
            inputMode="decimal"
            value={values.harvesting}
            onChange={(e) => onFieldChange("harvesting", e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="season-fertilizer">{p.fertilizerLabel}</Label>
          <Input
            id="season-fertilizer"
            data-testid="season-fertilizer"
            type="number"
            min="0"
            inputMode="decimal"
            value={values.fertilizer}
            onChange={(e) => onFieldChange("fertilizer", e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="season-other">{p.seasonOtherLabel}</Label>
          <Input
            id="season-other"
            data-testid="season-other"
            type="number"
            min="0"
            inputMode="decimal"
            value={values.seasonOther}
            onChange={(e) => onFieldChange("seasonOther", e.target.value)}
          />
        </div>
      </div>
    </Glass>
  );
}
