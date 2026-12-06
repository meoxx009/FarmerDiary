"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Sparkles, X } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { getCropById, getCropCatalogue, getDistricts, getStates } from "@/lib/data";
import type {
  AreaUnit,
  DiaryCropPrefill,
  RiskPreference,
  WaterAvailability,
} from "@/lib/engine";
import { getCropsInSeason, type SeasonId } from "@/lib/season";
import { cn } from "@/lib/utils";
import {
  Button,
  CropCombobox,
  Glass,
  Input,
  Label,
  SearchCombobox,
  SegmentedControl,
  Toggle,
  type SearchComboboxItem,
} from "@/components/ui";

export interface WizardCropEntry {
  cropId: string;
  yieldPerAcre: string;
  costPerAcre: string;
  yieldSource?: "user" | "diary";
  costSource?: "user" | "diary";
}

export interface PlannerWizardProps {
  planningSeason: SeasonId;
  stateCode: string;
  districtCode: string;
  onLocationChange: (state: string, district: string) => void;
  areaRaw: string;
  onAreaChange: (val: string) => void;
  unit: AreaUnit;
  onUnitChange: (unit: AreaUnit) => void;
  water: WaterAvailability;
  onWaterChange: (water: WaterAvailability) => void;
  riskPreference: RiskPreference;
  onRiskPreferenceChange: (pref: RiskPreference) => void;
  crops: ReadonlyArray<WizardCropEntry>;
  onCropsChange: (crops: ReadonlyArray<WizardCropEntry>) => void;
  diaryPrefills: ReadonlyMap<string, DiaryCropPrefill>;
  collapsed: boolean;
  onToggleCollapse: () => void;
  hasResults: boolean;
  loading: boolean;
  onAnalyse: () => void;
}

export function PlannerWizard({
  planningSeason,
  stateCode,
  districtCode,
  onLocationChange,
  areaRaw,
  onAreaChange,
  unit,
  onUnitChange,
  water,
  onWaterChange,
  riskPreference,
  onRiskPreferenceChange,
  crops,
  onCropsChange,
  diaryPrefills,
  collapsed,
  onToggleCollapse,
  hasResults,
  loading,
  onAnalyse,
}: PlannerWizardProps) {
  const { locale, t } = useI18n();
  const pp = t.plannerPage;
  const [showAllCrops, setShowAllCrops] = React.useState(false);

  const states = getStates();
  const districts = getDistricts(stateCode);

  const stateItems = React.useMemo<ReadonlyArray<SearchComboboxItem>>(
    () =>
      states.map((st) => ({
        value: st.code,
        label: locale === "hi" ? st.nameHi : st.nameEn,
        secondaryLabel: locale === "hi" ? st.nameEn : st.nameHi,
        aliases: [st.code, st.nameEn, st.nameHi],
      })),
    [states, locale]
  );

  const districtItems = React.useMemo<ReadonlyArray<SearchComboboxItem>>(
    () =>
      districts.map((dt) => ({
        value: dt.code,
        label: locale === "hi" ? dt.nameHi : dt.nameEn,
        secondaryLabel: locale === "hi" ? dt.nameEn : dt.nameHi,
        aliases: [dt.code, dt.nameEn, dt.nameHi],
      })),
    [districts, locale]
  );

  const catalogue = getCropCatalogue();
  const seasonCropIds = React.useMemo(
    () => getCropsInSeason(planningSeason),
    [planningSeason]
  );
  const seasonCropSet = React.useMemo(
    () => new Set(seasonCropIds),
    [seasonCropIds]
  );

  const quickPickCrops = React.useMemo(() => {
    const pool = showAllCrops
      ? catalogue.slice(0, 14)
      : catalogue.filter((c) => seasonCropSet.has(c.id)).slice(0, 10);
    return pool;
  }, [catalogue, seasonCropSet, showAllCrops]);

  const selectedIds = React.useMemo(
    () => new Set(crops.map((c) => c.cropId)),
    [crops]
  );

  const addCrop = (cropId: string) => {
    if (!cropId || selectedIds.has(cropId) || crops.length >= 6) return;
    const prefill = diaryPrefills.get(cropId);
    onCropsChange([
      ...crops,
      {
        cropId,
        yieldPerAcre:
          prefill?.expectedYieldPerAcre !== undefined
            ? String(prefill.expectedYieldPerAcre)
            : "",
        costPerAcre:
          prefill?.costPerAcre !== undefined ? String(prefill.costPerAcre) : "",
        yieldSource: prefill?.yieldSource,
        costSource: prefill?.costSource,
      },
    ]);
  };

  const removeCrop = (cropId: string) => {
    if (crops.length <= 1) return;
    onCropsChange(crops.filter((c) => c.cropId !== cropId));
  };

  const toggleQuickCrop = (cropId: string) => {
    if (selectedIds.has(cropId)) {
      removeCrop(cropId);
    } else {
      addCrop(cropId);
    }
  };

  const updateCropField = (
    cropId: string,
    field: "yieldPerAcre" | "costPerAcre",
    value: string
  ) => {
    onCropsChange(
      crops.map((item) =>
        item.cropId === cropId
          ? {
              ...item,
              [field]: value,
              ...(field === "yieldPerAcre"
                ? { yieldSource: "user" }
                : { costSource: "user" }),
            }
          : item
      )
    );
  };

  return (
    <Glass variant="frost" className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-lg font-extrabold text-ink">
            {pp.wizardTitle}
          </h2>
          <span className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 text-xs font-bold text-ink">
            {pp.cropsCountHint.replace("{count}", String(crops.length))}
          </span>
        </div>

        {hasResults && (
          <Button
            type="button"
            variant="secondary"
            onClick={onToggleCollapse}
            data-testid="planner-wizard-toggle"
          >
            <span>{collapsed ? pp.editInputsBtn : pp.hideInputsBtn}</span>
            {collapsed ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </Button>
        )}
      </div>

      {!collapsed && (
        <div className="mt-5 flex flex-col gap-5">
          {/* Location, Area + Unit, Water */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <Label>{pp.stateLabel}</Label>
              <SearchCombobox
                items={stateItems}
                value={stateCode || null}
                onChange={(nextState) => {
                  if (!nextState) return;
                  const nextDists = getDistricts(nextState);
                  onLocationChange(nextState, nextDists[0]?.code ?? "");
                }}
                placeholder={t.combobox.statePlaceholder}
                searchPlaceholder={t.combobox.searchPlaceholder}
                emptyText={t.combobox.emptyText}
                ariaLabel={pp.stateLabel}
                clearAriaLabel={t.combobox.clearAria}
                testId="planner-state-combobox"
              />
            </div>

            <div className="lg:col-span-3">
              <Label>{pp.districtLabel}</Label>
              <SearchCombobox
                items={districtItems}
                value={districtCode || null}
                onChange={(nextDist) => {
                  if (!nextDist) return;
                  onLocationChange(stateCode, nextDist);
                }}
                placeholder={t.combobox.districtPlaceholder}
                searchPlaceholder={t.combobox.searchPlaceholder}
                emptyText={t.combobox.emptyText}
                ariaLabel={pp.districtLabel}
                clearAriaLabel={t.combobox.clearAria}
                testId="planner-district-combobox"
              />
            </div>

            <div className="lg:col-span-2">
              <Label htmlFor="planner-area-input">{pp.areaLabel}</Label>
              <div className="flex flex-col gap-2">
                <Input
                  id="planner-area-input"
                  data-testid="planner-area-input"
                  type="number"
                  min="0.5"
                  step="0.5"
                  inputMode="decimal"
                  value={areaRaw}
                  onChange={(e) => onAreaChange(e.target.value)}
                />
                <SegmentedControl<AreaUnit>
                  layoutId="planner-area-unit"
                  ariaLabel={pp.areaLabel}
                  value={unit}
                  onChange={onUnitChange}
                  options={[
                    { value: "acre", label: pp.unitAcre },
                    { value: "hectare", label: pp.unitHectare },
                  ]}
                />
              </div>
            </div>

            <div className="lg:col-span-4">
              <Label>{pp.waterLabel}</Label>
              <SegmentedControl<WaterAvailability>
                layoutId="planner-water"
                ariaLabel={pp.waterLabel}
                value={water}
                onChange={onWaterChange}
                options={[
                  { value: "irrigated", label: pp.waterOptions.irrigated },
                  { value: "rainfed", label: pp.waterOptions.rainfed },
                  { value: "mixed", label: pp.waterOptions.mixed },
                ]}
              />
            </div>
          </div>

          {/* Risk preference */}
          <div className="flex flex-col gap-2 rounded-[20px] border border-ink/12 bg-white/55 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="mb-0">{pp.riskPrefLabel}</Label>
              <SegmentedControl<RiskPreference>
                layoutId="planner-risk-pref"
                ariaLabel={pp.riskPrefLabel}
                value={riskPreference}
                onChange={onRiskPreferenceChange}
                options={[
                  { value: "low", label: pp.riskPrefOptions.low },
                  { value: "balanced", label: pp.riskPrefOptions.balanced },
                  { value: "high", label: pp.riskPrefOptions.high },
                ]}
              />
            </div>
            <p className="text-xs font-medium text-ink-muted">
              {pp.riskPrefHelper}
            </p>
          </div>

          {/* Crops multi-select (1 to 6) */}
          <div className="flex flex-col gap-3 rounded-[20px] border border-ink/12 bg-white/55 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-display text-base font-extrabold text-ink">
                {pp.cropsSectionTitle}
              </p>
              <Toggle
                id="planner-show-all-crops"
                checked={showAllCrops}
                onCheckedChange={setShowAllCrops}
                label={pp.showAllCropsToggle}
                className="rounded-full bg-white/80 px-3 py-1.5"
              />
            </div>

            {/* Quick pick chips */}
            <div className="flex flex-wrap gap-2">
              {quickPickCrops.map((crop) => {
                const isSelected = selectedIds.has(crop.id);
                const label = locale === "hi" ? crop.nameHi : crop.nameEn;
                return (
                  <button
                    key={crop.id}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={!isSelected && crops.length >= 6}
                    onClick={() => toggleQuickCrop(crop.id)}
                    className={cn(
                      "inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                      isSelected
                        ? "border-ink/30 bg-blue text-ink"
                        : "border-ink/15 bg-white text-ink-muted hover:bg-blue-soft/60 hover:text-ink"
                    )}
                  >
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Searchable CropCombobox to add any crop */}
            <div className="max-w-sm">
              <Label>{pp.addCropLabel}</Label>
              <CropCombobox
                value={null}
                onChange={(cropId) => {
                  if (cropId) addCrop(cropId);
                }}
                testId="planner-add-crop-combobox"
                ariaLabel={pp.addCropLabel}
              />
            </div>

            {/* Selected crops + optional yield & cost per acre */}
            <div className="mt-2 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {crops.map((entry) => {
                const meta = getCropById(entry.cropId);
                const name = meta
                  ? locale === "hi"
                    ? meta.nameHi
                    : meta.nameEn
                  : entry.cropId;
                const prefill = diaryPrefills.get(entry.cropId);

                return (
                  <div
                    key={entry.cropId}
                    data-testid={`planner-crop-input-${entry.cropId}`}
                    className="flex flex-col gap-3 rounded-[18px] border border-ink/12 bg-white/80 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-extrabold text-ink">
                          {name}
                        </span>
                        {prefill &&
                          (entry.yieldSource === "diary" ||
                            entry.costSource === "diary") && (
                            <span className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 text-[10px] font-bold text-ink">
                              {pp.fromDiaryTag}
                            </span>
                          )}
                      </div>

                      {crops.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeCrop(entry.cropId)}
                          aria-label={`${pp.removeCropAria} ${name}`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white text-ink-muted hover:bg-blue-soft/60 hover:text-ink"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <Label htmlFor={`yield-${entry.cropId}`}>
                          {pp.yieldPerAcreLabel}
                        </Label>
                        <Input
                          id={`yield-${entry.cropId}`}
                          data-testid={`planner-yield-${entry.cropId}`}
                          type="number"
                          min="0"
                          step="0.5"
                          inputMode="decimal"
                          placeholder="—"
                          value={entry.yieldPerAcre}
                          onChange={(e) =>
                            updateCropField(
                              entry.cropId,
                              "yieldPerAcre",
                              e.target.value
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor={`cost-${entry.cropId}`}>
                          {pp.costPerAcreLabel}
                        </Label>
                        <Input
                          id={`cost-${entry.cropId}`}
                          data-testid={`planner-cost-${entry.cropId}`}
                          type="number"
                          min="0"
                          inputMode="decimal"
                          placeholder="—"
                          value={entry.costPerAcre}
                          onChange={(e) =>
                            updateCropField(
                              entry.cropId,
                              "costPerAcre",
                              e.target.value
                            )
                          }
                        />
                      </div>
                    </div>

                    {(!entry.yieldPerAcre.trim() ||
                      !entry.costPerAcre.trim()) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                        <span>{pp.addInputsHelper}</span>
                        <Link
                          href="/diary"
                          className="font-bold text-ink underline underline-offset-2 hover:text-ink-muted"
                        >
                          {pp.openDiaryLink}
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              loading={loading}
              onClick={onAnalyse}
              data-testid="planner-analyse-btn"
              className="w-full sm:w-auto"
            >
              <Sparkles className="h-4 w-4" strokeWidth={1.8} />
              <span>{pp.analyseCta}</span>
            </Button>
          </div>
        </div>
      )}
    </Glass>
  );
}
