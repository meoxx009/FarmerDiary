"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import type { Warehouse } from "@/lib/types";
import { Glass, Input, Label, SelectField } from "@/components/ui";

export interface StorageAssumptionsProps {
  t: TranslationDictionary;
  warehouses: ReadonlyArray<Warehouse>;
  selectedWarehouseId: string;
  onWarehouseChange: (id: string) => void;
  storageRatePerQtlMonth: string;
  onStorageRateChange: (val: string) => void;
  monthsToStore: string;
  onMonthsChange: (val: string) => void;
  annualInterestPct: string;
  onInterestChange: (val: string) => void;
  hasNegativeInput: boolean;
}

export function StorageAssumptions({
  t,
  warehouses,
  selectedWarehouseId,
  onWarehouseChange,
  storageRatePerQtlMonth,
  onStorageRateChange,
  monthsToStore,
  onMonthsChange,
  annualInterestPct,
  onInterestChange,
  hasNegativeInput,
}: StorageAssumptionsProps) {
  const a = t.advicePage;

  const warehouseOptions = React.useMemo(
    () =>
      warehouses.map((w) => ({
        value: w.id,
        label: `${w.name} (₹${Math.round(w.pricePerMonth / 10)}/qtl)`,
      })),
    [warehouses]
  );

  return (
    <Glass variant="frost" className="p-5 sm:p-6">
      <h2 className="font-display text-lg font-bold text-ink">
        {a.assumptionsTitle}
      </h2>

      {hasNegativeInput && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-2xl border border-warn/40 bg-white/80 px-3.5 py-2 text-sm font-medium text-warn"
        >
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{a.validationNonNegative}</span>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label>{a.warehouseSelectLabel}</Label>
          <SelectField
            ariaLabel={a.warehouseSelectLabel}
            value={selectedWarehouseId}
            onValueChange={onWarehouseChange}
            options={warehouseOptions}
          />
          <p className="text-xs text-ink-muted">{a.warehouseRateHint}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="advice-storage-rate">{a.storageRateLabel}</Label>
          <Input
            id="advice-storage-rate"
            type="number"
            min="0"
            step="1"
            value={storageRatePerQtlMonth}
            onChange={(e) => onStorageRateChange(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="advice-months-store">{a.monthsToStoreLabel}</Label>
          <Input
            id="advice-months-store"
            type="number"
            min="0"
            step="0.5"
            value={monthsToStore}
            onChange={(e) => onMonthsChange(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="advice-interest-rate">{a.interestRateLabel}</Label>
          <Input
            id="advice-interest-rate"
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={annualInterestPct}
            onChange={(e) => onInterestChange(e.target.value)}
          />
        </div>
      </div>
    </Glass>
  );
}
