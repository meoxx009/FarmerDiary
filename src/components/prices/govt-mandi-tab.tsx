"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import type { PricesDataPayload } from "@/hooks/use-prices-data";
import type { Locale, TranslationDictionary } from "@/i18n/types";
import { netPerQuintal } from "@/lib/engine";
import { INDIAN_LOCATIONS } from "@/lib/data/locations";
import { DemoDataChip, LastUpdated } from "@/components/ui/badges";
import { Glass } from "@/components/ui/glass";
import { Input, Label } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CountUp, Shimmer } from "@/components/motion";

const MandiHistoryChart = dynamic(
  () => import("./mandi-history-chart").then((m) => m.MandiHistoryChart),
  {
    ssr: false,
    loading: () => <Shimmer rounded="card" className="h-[260px] w-full" />,
  }
);

type SortMode = "net" | "price" | "nearest";

function formatShortTimestamp(isoString: string): string {
  const dt = new Date(isoString);
  const datePart = dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
  const timePart = dt.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${datePart}, ${timePart}`;
}

export function GovtMandiTab({
  data,
  locale,
  t,
}: {
  data: PricesDataPayload;
  locale: Locale;
  t: TranslationDictionary;
}) {
  const g = t.pricesPage.govt;
  const transportInputRef = React.useRef<HTMLInputElement | null>(null);

  const [transportText, setTransportText] = React.useState("");
  const [manualKmByMandi, setManualKmByMandi] = React.useState<
    Record<string, string>
  >({});
  const [sortBy, setSortBy] = React.useState<SortMode>("price");
  const [visibleLimit, setVisibleLimit] = React.useState(25);

  const parsedTransport = Number(transportText);
  const hasTransport =
    transportText.trim() !== "" &&
    Number.isFinite(parsedTransport) &&
    parsedTransport >= 0;

  const getDistrictLabel = (stateCode: string, districtCode: string) => {
    const st = INDIAN_LOCATIONS.find((s) => s.code === stateCode);
    const dt = st?.districts.find((d) => d.code === districtCode);
    if (!dt) return districtCode;
    return locale === "hi" ? dt.nameHi : dt.nameEn;
  };

  const rows = React.useMemo(() => {
    const mapped = data.nearbyMandis.map((item) => {
      const manualRaw = manualKmByMandi[item.mandi.id];
      const manualNum =
        manualRaw !== undefined && manualRaw.trim() !== ""
          ? Number(manualRaw)
          : NaN;
      const effectiveKm = Number.isFinite(manualNum) ? manualNum : item.approxKm;
      const isApprox = !Number.isFinite(manualNum);

      const transportForMandi =
        item.mandi.id === data.activeMandi.id ? 0 : parsedTransport;

      const netValue = hasTransport
        ? Math.round(
            netPerQuintal({
              price: item.record.modal,
              commissionPct: 0.02,
              mandiFeePct: 0.01,
              shrinkagePct: 0.01,
              transportPerQtl: transportForMandi,
              loadingPerQtl: 20,
            })
          )
        : null;

      return {
        ...item,
        effectiveKm,
        isApprox,
        netValue,
      };
    });

    return [...mapped].sort((a, b) => {
      if (sortBy === "nearest") {
        return a.effectiveKm - b.effectiveKm;
      }
      if (sortBy === "net" && a.netValue !== null && b.netValue !== null) {
        return b.netValue - a.netValue;
      }
      return b.record.modal - a.record.modal;
    });
  }, [
    data.nearbyMandis,
    data.activeMandi.id,
    manualKmByMandi,
    hasTransport,
    parsedTransport,
    sortBy,
  ]);

  const cropName = locale === "hi" ? data.crop.nameHi : data.crop.nameEn;
  const mandiName =
    locale === "hi" ? data.activeMandi.nameHi : data.activeMandi.nameEn;

  const visibleRows = React.useMemo(
    () => rows.slice(0, visibleLimit),
    [rows, visibleLimit]
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Top: Latest Daily Hero Card + 6-Month Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Glass
          variant="blue"
          className="flex flex-col justify-between gap-4 p-6 lg:col-span-5"
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-ink/15 bg-white/80 px-3 py-1 text-xs font-semibold text-ink">
                {g.latestBadge}
              </span>
              {data.latestPrice.demo && (
                <DemoDataChip label={t.foundation.demoChip} />
              )}
            </div>

            <div>
              <p className="text-sm font-semibold text-ink-muted">
                {cropName} ({data.latestPrice.variety}) • {mandiName}
              </p>
              <p className="key-number mt-1 text-ink">
                ₹<CountUp value={data.latestPrice.modal} />
                <span className="ml-1.5 font-sans text-sm font-medium text-ink-muted">
                  / qtl
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm font-semibold text-ink">
              <span>
                {g.minLabel}: ₹{data.latestPrice.min.toLocaleString("en-IN")}
              </span>
              <span>
                {g.maxLabel}: ₹{data.latestPrice.max.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          <div className="border-t border-ink/12 pt-3">
            <LastUpdated
              prefix={t.foundation.lastUpdatedPrefix}
              timestamp={formatShortTimestamp(data.latestPrice.fetchedAt)}
              source={g.sourceTag}
            />
          </div>
        </Glass>

        <Glass
          variant="frost"
          className="flex flex-col justify-between gap-3 p-5 sm:p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-lg font-extrabold text-ink">
              {g.chartTitle}
            </p>
            {data.history6m.demo && (
              <DemoDataChip label={t.foundation.demoChip} />
            )}
          </div>

          <MandiHistoryChart
            points={data.history6m.points}
            tooltipLabels={{
              min: g.tooltipMin,
              modal: g.tooltipModal,
              max: g.tooltipMax,
            }}
          />

          <p className="text-xs text-ink-muted">{g.gapNote}</p>
        </Glass>
      </div>

      {/* Nearby Mandis Comparison */}
      <Glass variant="frost" className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="eyebrow">{g.nearbyTitle}</p>
            <div className="mt-2 max-w-xs">
              <Label htmlFor="prices-transport-input">
                {g.transportInputLabel}
              </Label>
              <Input
                ref={transportInputRef}
                id="prices-transport-input"
                type="number"
                min={0}
                value={transportText}
                onChange={(e) => setTransportText(e.target.value)}
                placeholder={g.transportInputPlaceholder}
                className="mt-1.5"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{g.sortLabel}</Label>
            <SegmentedControl
              layoutId="prices-nearby-sort"
              ariaLabel={g.sortLabel}
              value={sortBy}
              onChange={setSortBy}
              options={[
                { value: "net", label: g.sortNet },
                { value: "price", label: g.sortPrice },
                { value: "nearest", label: g.sortNearest },
              ]}
            />
          </div>
        </div>

        {/* Desktop Striped Table */}
        <div className="hidden overflow-x-auto rounded-[20px] border border-ink/12 md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-ink/12 bg-white/60">
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {g.colMandi}
                </th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {g.colDistrict}
                </th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {g.colDistance}
                </th>
                <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {g.colModal}
                </th>
                <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {g.colNet}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr
                  key={row.mandi.id}
                  className="border-b border-ink/12 transition-colors last:border-b-0 even:bg-blue-soft/45 hover:bg-white/80"
                >
                  <td className="px-4 py-3 font-semibold text-ink">
                    {locale === "hi" ? row.mandi.nameHi : row.mandi.nameEn}
                  </td>
                  <td className="px-4 py-3 text-ink-muted">
                    {getDistrictLabel(row.mandi.state, row.mandi.district)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        aria-label={`${g.colDistance} ${row.mandi.nameEn}`}
                        value={manualKmByMandi[row.mandi.id] ?? ""}
                        onChange={(e) =>
                          setManualKmByMandi((prev) => ({
                            ...prev,
                            [row.mandi.id]: e.target.value,
                          }))
                        }
                        placeholder={String(row.approxKm)}
                        className="min-h-[44px] w-20 rounded-full border border-ink/15 bg-white/80 px-3 text-sm font-medium tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                      />
                      <span className="text-xs text-ink-muted">
                        {row.isApprox ? g.approxLabel : "km"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-display font-extrabold tabular-nums text-ink">
                    ₹{row.record.modal.toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.netValue !== null ? (
                      <span className="font-display font-extrabold tabular-nums text-ink">
                        ₹{row.netValue.toLocaleString("en-IN")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => transportInputRef.current?.focus()}
                        className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-ink/15 bg-white/75 px-3 text-xs font-semibold text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                      >
                        {g.addTransportHint}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards (solid-frost keeps <= 3 concurrent backdrop-filter layers) */}
        <div className="flex flex-col gap-3 md:hidden">
          {visibleRows.map((row) => (
            <Glass
              key={row.mandi.id}
              variant="solid-frost"
              className="flex flex-col gap-3 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-lg font-extrabold text-ink">
                    {locale === "hi" ? row.mandi.nameHi : row.mandi.nameEn}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {getDistrictLabel(row.mandi.state, row.mandi.district)}
                  </p>
                </div>
                <p className="font-display text-lg font-extrabold tabular-nums text-ink">
                  ₹{row.record.modal.toLocaleString("en-IN")}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/12 pt-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    aria-label={`${g.colDistance} ${row.mandi.nameEn}`}
                    value={manualKmByMandi[row.mandi.id] ?? ""}
                    onChange={(e) =>
                      setManualKmByMandi((prev) => ({
                        ...prev,
                        [row.mandi.id]: e.target.value,
                      }))
                    }
                    placeholder={String(row.approxKm)}
                    className="min-h-[44px] w-20 rounded-full border border-ink/15 bg-white/80 px-3 text-sm font-medium tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  />
                  <span className="text-xs text-ink-muted">
                    {row.isApprox ? g.approxLabel : "km"}
                  </span>
                </div>

                {row.netValue !== null ? (
                  <span className="text-sm font-extrabold tabular-nums text-ink">
                    {g.colNet}: ₹{row.netValue.toLocaleString("en-IN")}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => transportInputRef.current?.focus()}
                    className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-ink/15 bg-white/75 px-3 text-xs font-semibold text-ink"
                  >
                    {g.addTransportHint}
                  </button>
                )}
              </div>
            </Glass>
          ))}
        </div>

        {rows.length > visibleRows.length && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setVisibleLimit((n) => n + 25)}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-ink/20 bg-white/85 px-5 text-sm font-semibold text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {locale === "hi"
                ? `और दिखाएं (${rows.length - visibleRows.length} शेष)`
                : `Show more (${rows.length - visibleRows.length} more)`}
            </button>
          </div>
        )}
      </Glass>
    </div>
  );
}
