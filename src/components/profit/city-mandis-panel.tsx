"use client";

import * as React from "react";
import { Award, Store } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import {
  getCityMandiPrices,
  getCropById,
  type CityMandiPriceRow,
} from "@/lib/data";
import { formatDateForLocale } from "@/lib/season";
import { formatInr, formatLastUpdatedTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  CropCombobox,
  DemoDataChip,
  EmptyState,
  ErrorRetry,
  LastUpdated,
  SegmentedControl,
  SkeletonCard,
  Toggle,
} from "@/components/ui";

export interface CityMandisPanelProps {
  cityKey: "A" | "B";
  stateCode: string;
  districtCode: string;
  cityLabel: string;
  calculatorCropId: string;
  onCalculatorCropChange: (nextCropId: string) => void;
  selectedMandiId: string | null;
  onSelectMandi: (row: CityMandiPriceRow) => void;
  onRowsLoaded?: (
    rows: ReadonlyArray<CityMandiPriceRow>,
    contextKey: string
  ) => void;
  demoMode: boolean;
}

export function CityMandisPanel({
  cityKey,
  stateCode,
  districtCode,
  cityLabel,
  calculatorCropId,
  onCalculatorCropChange,
  selectedMandiId,
  onSelectMandi,
  onRowsLoaded,
  demoMode,
}: CityMandisPanelProps) {
  const { locale, t } = useI18n();
  const p = t.profitPage;

  const [sameAsCalc, setSameAsCalc] = React.useState(true);
  const [browseCropId, setBrowseCropId] = React.useState(calculatorCropId);
  const [sortBy, setSortBy] = React.useState<"modal" | "name">("modal");
  const [rows, setRows] = React.useState<ReadonlyArray<CityMandiPriceRow>>([]);
  const [fromCache, setFromCache] = React.useState(false);
  const [errorState, setErrorState] = React.useState<{
    key: string;
    message: string;
  } | null>(null);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [retryCount, setRetryCount] = React.useState(0);

  const activeCropId = sameAsCalc ? calculatorCropId : browseCropId;
  const fetchKey = `${stateCode}:${districtCode}:${activeCropId}:${demoMode}:${retryCount}`;
  const loading = loadedKey !== fetchKey;
  const error = errorState?.key === fetchKey ? errorState.message : null;
  const canUsePrice = sameAsCalc || activeCropId === calculatorCropId;

  const onRowsLoadedRef = React.useRef(onRowsLoaded);
  React.useEffect(() => {
    onRowsLoadedRef.current = onRowsLoaded;
  }, [onRowsLoaded]);

  React.useEffect(() => {
    if (!districtCode) return;
    let active = true;

    getCityMandiPrices(
      stateCode,
      districtCode,
      activeCropId,
      demoMode ? "demo" : "live"
    )
      .then((res) => {
        if (!active) return;
        setRows(res.rows);
        setFromCache(res.fromCache);
        setErrorState(null);
        setLoadedKey(fetchKey);
        if (sameAsCalc || activeCropId === calculatorCropId) {
          onRowsLoadedRef.current?.(
            res.rows,
            `${stateCode}:${districtCode}:${activeCropId}:${demoMode}`
          );
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorState({
          key: fetchKey,
          message: err instanceof Error ? err.message : "Load error",
        });
        setRows([]);
        setLoadedKey(fetchKey);
      });

    return () => {
      active = false;
    };
  }, [
    stateCode,
    districtCode,
    activeCropId,
    demoMode,
    retryCount,
    fetchKey,
    sameAsCalc,
    calculatorCropId,
  ]);

  const activeCropObj = getCropById(activeCropId);
  const activeCropLabel = activeCropObj
    ? locale === "hi"
      ? activeCropObj.nameHi
      : activeCropObj.nameEn
    : activeCropId;

  const highestModalMandiId = React.useMemo(() => {
    if (rows.length === 0) return null;
    let best = rows[0];
    for (const r of rows) {
      if (r.modal > best.modal) best = r;
    }
    return best.mandiId;
  }, [rows]);

  const sortedRows = React.useMemo(() => {
    const copy = [...rows];
    if (sortBy === "modal") {
      copy.sort((a, b) => b.modal - a.modal);
    } else {
      copy.sort((a, b) => {
        const na = locale === "hi" ? a.mandiNameHi : a.mandiNameEn;
        const nb = locale === "hi" ? b.mandiNameHi : b.mandiNameEn;
        return na.localeCompare(nb, locale === "hi" ? "hi" : "en");
      });
    }
    return copy;
  }, [rows, sortBy, locale]);

  const countText = p.mandisCountLine
    .replace("{count}", String(rows.length))
    .replace("{crop}", activeCropLabel)
    .replace("{city}", cityLabel);

  const emptyText = p.mandisEmptyLine
    .replace("{crop}", activeCropLabel)
    .replace("{city}", cityLabel);

  const radioGroupName = `profit-mandi-select-${cityKey.toLowerCase()}`;

  return (
    <div
      data-testid={`city-mandis-panel-${cityKey.toLowerCase()}`}
      className="flex flex-col gap-3 rounded-[20px] border border-ink/12 bg-white/55 p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-extrabold text-ink">
            {p.mandisPanelTitle.replace("{city}", cityLabel)}
          </h3>
          {!loading && !error && (
            <p className="text-xs font-medium text-ink-muted">{countText}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {fromCache && (
            <span className="rounded-full border border-ink/20 bg-blue-soft px-2.5 py-0.5 text-[11px] font-bold text-ink">
              {p.cachedTag}
            </span>
          )}
          {rows.some((r) => r.demo) && (
            <DemoDataChip label={t.foundation.demoChip} />
          )}
        </div>
      </div>

      {/* Own crop picker + Same as calculator crop toggle */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:items-center">
        <CropCombobox
          value={activeCropId}
          onChange={(nextCropId) => {
            if (!nextCropId) return;
            if (sameAsCalc) {
              onCalculatorCropChange(nextCropId);
            } else {
              setBrowseCropId(nextCropId);
            }
          }}
          testId={`profit-city-${cityKey.toLowerCase()}-panel-crop`}
          ariaLabel={p.cropLabel}
        />

        <Toggle
          id={`same-crop-toggle-${cityKey.toLowerCase()}`}
          checked={sameAsCalc}
          onCheckedChange={(checked) => {
            setSameAsCalc(checked);
            if (!checked) {
              setBrowseCropId(calculatorCropId);
            }
          }}
          label={p.sameAsCalcCropLabel}
          className="rounded-full bg-white/75 px-3 py-1.5"
        />
      </div>

      {!canUsePrice && (
        <p className="rounded-[14px] border border-ink/12 bg-blue-soft/60 px-3 py-2 text-xs font-medium text-ink">
          {p.panelCropHelperDifferent.replace("{crop}", activeCropLabel)}
        </p>
      )}

      {/* Sort bar */}
      {rows.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-muted">
            {p.sortLabel}
          </span>
          <SegmentedControl<"modal" | "name">
            layoutId={`mandis-sort-${cityKey}`}
            ariaLabel={p.sortLabel}
            value={sortBy}
            onChange={setSortBy}
            options={[
              { value: "modal", label: p.sortModalDesc },
              { value: "name", label: p.sortNameAsc },
            ]}
          />
        </div>
      )}

      {loading ? (
        <SkeletonCard className="min-h-[120px]" />
      ) : error ? (
        <ErrorRetry
          message={p.mandisErrorLine.replace("{city}", cityLabel)}
          retryLabel={p.retryBtn}
          onRetry={() => setRetryCount((c) => c + 1)}
        />
      ) : sortedRows.length === 0 ? (
        <EmptyState icon={Store} message={emptyText} />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-ink/12 text-[11px] font-bold tracking-wide uppercase text-ink-muted">
                  <th className="py-2 pr-2">{p.selectMandiRadio}</th>
                  <th className="py-2 pr-3">{p.colMandi}</th>
                  <th className="py-2 pr-2 tabular-nums">{p.colMin}</th>
                  <th className="py-2 pr-2 tabular-nums">{p.colMax}</th>
                  <th className="py-2 pr-2 tabular-nums">{p.colModal}</th>
                  <th className="py-2 pr-2">{p.colArrivalDate}</th>
                  <th className="py-2">{p.colSource}</th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row) => {
                  const isSelected =
                    canUsePrice && selectedMandiId === row.mandiId;
                  const isHighest = row.mandiId === highestModalMandiId;
                  const mandiName =
                    locale === "hi" ? row.mandiNameHi : row.mandiNameEn;
                  const dateLabel = formatDateForLocale(row.date, locale);

                  return (
                    <tr
                      key={row.mandiId}
                      data-testid={`mandi-row-${cityKey.toLowerCase()}-${row.mandiId}`}
                      className={cn(
                        "border-b border-ink/8 transition-colors last:border-b-0",
                        isSelected && "bg-blue-soft/45"
                      )}
                    >
                      <td className="py-2.5 pr-2 align-top">
                        <label
                          className={cn(
                            "inline-flex min-h-[44px] items-center gap-2",
                            canUsePrice
                              ? "cursor-pointer"
                              : "cursor-not-allowed opacity-45"
                          )}
                        >
                          <input
                            type="radio"
                            name={radioGroupName}
                            checked={isSelected}
                            disabled={!canUsePrice}
                            aria-label={`${p.selectMandiRadio}: ${mandiName}`}
                            onChange={() => onSelectMandi(row)}
                            className="h-4 w-4 accent-ink"
                          />
                        </label>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <div className="flex flex-col gap-1">
                          <span className="font-semibold text-ink">
                            {mandiName}
                          </span>
                          {isHighest && (
                            <span className="inline-flex w-fit items-center gap-1 rounded-full border border-ink/15 bg-blue-soft px-2 py-0.5 text-[10px] font-bold text-ink">
                              <Award className="h-3 w-3" strokeWidth={1.6} />
                              {p.highestModalBadge}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-2 align-top tabular-nums text-ink-muted">
                        {formatInr(row.min, locale)}
                      </td>
                      <td className="py-2.5 pr-2 align-top tabular-nums text-ink-muted">
                        {formatInr(row.max, locale)}
                      </td>
                      <td className="py-2.5 pr-2 align-top font-bold tabular-nums text-ink">
                        {formatInr(row.modal, locale)}
                      </td>
                      <td className="py-2.5 pr-2 align-top whitespace-nowrap text-ink-muted">
                        {dateLabel}
                      </td>
                      <td className="py-2.5 align-top">
                        <LastUpdated
                          prefix={t.foundation.lastUpdatedPrefix}
                          timestamp={formatLastUpdatedTime(
                            row.fetchedAt,
                            locale
                          )}
                          source={row.source || p.defaultSourceLabel}
                          className="text-[11px]"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked cards */}
          <div className="flex flex-col gap-2 sm:hidden">
            {sortedRows.map((row) => {
              const isSelected =
                canUsePrice && selectedMandiId === row.mandiId;
              const isHighest = row.mandiId === highestModalMandiId;
              const mandiName =
                locale === "hi" ? row.mandiNameHi : row.mandiNameEn;
              const dateLabel = formatDateForLocale(row.date, locale);

              return (
                <button
                  key={row.mandiId}
                  type="button"
                  disabled={!canUsePrice}
                  onClick={() => onSelectMandi(row)}
                  className={cn(
                    "flex min-h-[44px] w-full flex-col gap-1.5 rounded-[16px] border p-3 text-left transition-colors",
                    isSelected
                      ? "border-ink/35 bg-blue-soft/65"
                      : "border-ink/12 bg-white/80",
                    canUsePrice
                      ? "cursor-pointer"
                      : "cursor-not-allowed opacity-50"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-bold text-ink">
                        {mandiName}
                      </span>
                      {isHighest && (
                        <span className="inline-flex w-fit items-center gap-1 rounded-full border border-ink/15 bg-blue-soft px-2 py-0.5 text-[10px] font-bold text-ink">
                          <Award className="h-3 w-3" strokeWidth={1.6} />
                          {p.highestModalBadge}
                        </span>
                      )}
                    </div>
                    <span className="font-display text-base font-extrabold tabular-nums text-ink">
                      {formatInr(row.modal, locale)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                    <span className="tabular-nums">
                      {p.colMin}: {formatInr(row.min, locale)} · {p.colMax}:{" "}
                      {formatInr(row.max, locale)}
                    </span>
                    <span>{dateLabel}</span>
                  </div>

                  <LastUpdated
                    prefix={t.foundation.lastUpdatedPrefix}
                    timestamp={formatLastUpdatedTime(
                      row.fetchedAt,
                      locale
                    )}
                    source={row.source || p.defaultSourceLabel}
                    className="text-[11px]"
                  />
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
