"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Copy, RotateCcw } from "lucide-react";
import { springTransition } from "@/components/motion/springs";
import { useI18n } from "@/i18n/i18n-context";
import {
  getDistricts,
  getStates,
  type CityMandiPriceRow,
} from "@/lib/data";
import {
  Button,
  Glass,
  Input,
  Label,
  SearchCombobox,
  SegmentedControl,
  type SearchComboboxItem,
} from "@/components/ui";
import { CityMandisPanel } from "./city-mandis-panel";

export interface CityFormValues {
  price: string;
  distanceKm: string;
  tripTransportTotal: string;
  loadingPerQtl: string;
  commissionPct: string;
  mandiFeePct: string;
  shrinkagePct: string;
  otherSellingPerQtl: string;
}

export interface CityProfitCardProps {
  cityKey: "A" | "B";
  cityTitle: string;
  stateCode: string;
  districtCode: string;
  cityLabel: string;
  cityALabelForNoneNotice?: string;
  onStateChange: (nextState: string | null) => void;
  onDistrictChange: (nextDistrict: string | null) => void;
  isOptional?: boolean;
  compareMode?: "compare" | "none";
  onCompareModeChange?: (mode: "compare" | "none") => void;
  calculatorCropId: string;
  onCalculatorCropChange: (nextCropId: string) => void;
  selectedMandiId: string | null;
  selectedMandiModal: number | null;
  priceEditedByUser: boolean;
  onSelectMandi: (row: CityMandiPriceRow) => void;
  onRowsLoaded: (
    rows: ReadonlyArray<CityMandiPriceRow>,
    contextKey: string
  ) => void;
  onResetToMandiPrice: () => void;
  formValues: CityFormValues;
  onFormFieldChange: (field: keyof CityFormValues, value: string) => void;
  onCopyChargesFromA?: () => void;
  demoMode: boolean;
}

export function CityProfitCard({
  cityKey,
  cityTitle,
  stateCode,
  districtCode,
  cityLabel,
  cityALabelForNoneNotice,
  onStateChange,
  onDistrictChange,
  isOptional = false,
  compareMode = "compare",
  onCompareModeChange,
  calculatorCropId,
  onCalculatorCropChange,
  selectedMandiId,
  selectedMandiModal,
  priceEditedByUser,
  onSelectMandi,
  onRowsLoaded,
  onResetToMandiPrice,
  formValues,
  onFormFieldChange,
  onCopyChargesFromA,
  demoMode,
}: CityProfitCardProps) {
  const { locale, t } = useI18n();
  const p = t.profitPage;
  const prefersReduced = useReducedMotion();
  const keyLower = cityKey.toLowerCase();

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

  const isCollapsedNone = isOptional && compareMode === "none";

  return (
    <Glass
      variant="frost"
      data-testid={`profit-city-${keyLower}-card`}
      className="flex flex-col gap-4 p-5 sm:p-6"
    >
      {/* Card title & City B compare/none toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold text-ink">
          {cityTitle}
        </h2>
        {isOptional && onCompareModeChange && (
          <SegmentedControl<"compare" | "none">
            layoutId="profit-city-b-mode"
            ariaLabel={cityTitle}
            value={compareMode}
            onChange={onCompareModeChange}
            options={[
              { value: "compare", label: p.compareToggleCompare },
              { value: "none", label: p.compareToggleNone },
            ]}
          />
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {isCollapsedNone ? (
          <motion.div
            key="city-b-none"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={springTransition(prefersReduced, "gentle")}
            data-testid="city-b-collapsed-notice"
            className="flex flex-col items-start gap-3 rounded-[20px] border border-ink/12 bg-white/55 p-4"
          >
            <p className="text-sm font-medium text-ink-muted">
              {p.cityBNoneCollapsed.replace(
                "{cityA}",
                cityALabelForNoneNotice ?? cityLabel
              )}
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onCompareModeChange?.("compare")}
              data-testid="city-b-choose-city-btn"
            >
              {p.chooseCityBtn}
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key="city-active"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={springTransition(prefersReduced, "gentle")}
            className="flex flex-col gap-4"
          >
            {/* State & City/District pickers */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>{p.stateLabel}</Label>
                <SearchCombobox
                  items={stateItems}
                  value={stateCode || null}
                  onChange={(nextVal) => onStateChange(nextVal)}
                  allowNone={isOptional}
                  noneLabel={t.combobox.noneLabel}
                  placeholder={t.combobox.statePlaceholder}
                  searchPlaceholder={t.combobox.searchPlaceholder}
                  emptyText={t.combobox.emptyText}
                  ariaLabel={`${cityTitle} - ${p.stateLabel}`}
                  clearAriaLabel={t.combobox.clearAria}
                  testId={`profit-city-${keyLower}-state`}
                />
              </div>

              <div>
                <Label>{p.cityLabel}</Label>
                <SearchCombobox
                  items={districtItems}
                  value={districtCode || null}
                  onChange={(nextVal) => onDistrictChange(nextVal)}
                  allowNone={isOptional}
                  noneLabel={t.combobox.noneLabel}
                  placeholder={t.combobox.districtPlaceholder}
                  searchPlaceholder={t.combobox.searchPlaceholder}
                  emptyText={t.combobox.emptyText}
                  ariaLabel={`${cityTitle} - ${p.cityLabel}`}
                  clearAriaLabel={t.combobox.clearAria}
                  testId={`profit-city-${keyLower}-district`}
                />
              </div>
            </div>

            {/* Mandis in <City> panel */}
            <CityMandisPanel
              cityKey={cityKey}
              stateCode={stateCode}
              districtCode={districtCode}
              cityLabel={cityLabel}
              calculatorCropId={calculatorCropId}
              onCalculatorCropChange={onCalculatorCropChange}
              selectedMandiId={selectedMandiId}
              onSelectMandi={onSelectMandi}
              onRowsLoaded={onRowsLoaded}
              demoMode={demoMode}
            />

            {/* Per-city selling price & manual transport & charges */}
            <div className="flex flex-col gap-3 rounded-[20px] border border-ink/12 bg-white/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-extrabold text-ink">
                    {p.sellingCostsTitle}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {p.sellingCostsHelper}
                  </p>
                </div>

                {cityKey === "B" && onCopyChargesFromA && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={onCopyChargesFromA}
                    data-testid="copy-charges-from-a"
                    className="text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>{p.copyChargesFromABtn}</span>
                  </Button>
                )}
              </div>

              {/* Selling price + edited-by-you note + reset link */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor={`profit-price-${keyLower}`}>
                    {p.priceLabel}
                  </Label>
                  {priceEditedByUser && selectedMandiModal !== null && (
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        data-testid={`edited-by-you-${keyLower}`}
                        className="rounded-full border border-ink/15 bg-blue-soft px-2 py-0.5 font-semibold text-ink"
                      >
                        {p.editedByYouNote}
                      </span>
                      <button
                        type="button"
                        onClick={onResetToMandiPrice}
                        data-testid={`reset-mandi-price-${keyLower}`}
                        className="inline-flex cursor-pointer items-center gap-1 font-bold text-ink underline underline-offset-2 hover:text-ink-muted"
                      >
                        <RotateCcw className="h-3 w-3" strokeWidth={1.8} />
                        <span>{p.resetToMandiPrice}</span>
                      </button>
                    </div>
                  )}
                </div>
                <Input
                  id={`profit-price-${keyLower}`}
                  data-testid={`profit-price-${keyLower}`}
                  type="number"
                  min="0"
                  inputMode="decimal"
                  value={formValues.price}
                  onChange={(e) => onFormFieldChange("price", e.target.value)}
                />
              </div>

              {/* Distance & Trip transport (both manual, Rule 8) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor={`profit-distance-${keyLower}`}>
                    {p.distanceLabel}
                  </Label>
                  <Input
                    id={`profit-distance-${keyLower}`}
                    data-testid={`profit-distance-${keyLower}`}
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={formValues.distanceKm}
                    onChange={(e) =>
                      onFormFieldChange("distanceKm", e.target.value)
                    }
                  />
                </div>
                <div>
                  <Label htmlFor={`profit-transport-${keyLower}`}>
                    {p.tripTransportLabel}
                  </Label>
                  <Input
                    id={`profit-transport-${keyLower}`}
                    data-testid={`profit-transport-${keyLower}`}
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={formValues.tripTransportTotal}
                    onChange={(e) =>
                      onFormFieldChange("tripTransportTotal", e.target.value)
                    }
                  />
                </div>
              </div>

              {/* 5 selling charge fields (per city) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <Label htmlFor={`profit-commission-${keyLower}`}>
                    {p.commissionLabel}
                  </Label>
                  <Input
                    id={`profit-commission-${keyLower}`}
                    data-testid={`profit-commission-${keyLower}`}
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    inputMode="decimal"
                    value={formValues.commissionPct}
                    onChange={(e) =>
                      onFormFieldChange("commissionPct", e.target.value)
                    }
                  />
                </div>
                <div>
                  <Label htmlFor={`profit-mandi-fee-${keyLower}`}>
                    {p.mandiFeeLabel}
                  </Label>
                  <Input
                    id={`profit-mandi-fee-${keyLower}`}
                    data-testid={`profit-mandi-fee-${keyLower}`}
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    inputMode="decimal"
                    value={formValues.mandiFeePct}
                    onChange={(e) =>
                      onFormFieldChange("mandiFeePct", e.target.value)
                    }
                  />
                </div>
                <div>
                  <Label htmlFor={`profit-shrinkage-${keyLower}`}>
                    {p.shrinkageLabel}
                  </Label>
                  <Input
                    id={`profit-shrinkage-${keyLower}`}
                    data-testid={`profit-shrinkage-${keyLower}`}
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    inputMode="decimal"
                    value={formValues.shrinkagePct}
                    onChange={(e) =>
                      onFormFieldChange("shrinkagePct", e.target.value)
                    }
                  />
                </div>
                <div>
                  <Label htmlFor={`profit-loading-${keyLower}`}>
                    {p.loadingLabel}
                  </Label>
                  <Input
                    id={`profit-loading-${keyLower}`}
                    data-testid={`profit-loading-${keyLower}`}
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={formValues.loadingPerQtl}
                    onChange={(e) =>
                      onFormFieldChange("loadingPerQtl", e.target.value)
                    }
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-2">
                  <Label htmlFor={`profit-other-${keyLower}`}>
                    {p.otherPerQtlLabel}
                  </Label>
                  <Input
                    id={`profit-other-${keyLower}`}
                    data-testid={`profit-other-${keyLower}`}
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={formValues.otherSellingPerQtl}
                    onChange={(e) =>
                      onFormFieldChange("otherSellingPerQtl", e.target.value)
                    }
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Glass>
  );
}
