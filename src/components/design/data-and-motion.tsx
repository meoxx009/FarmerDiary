"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Inbox } from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import type { PriceChartPoint } from "@/components/ui/price-chart";
import {
  CountUp,
  LiquidBlob,
  MagneticButton,
  Reveal,
} from "@/components/motion";
import {
  Button,
  DataTable,
  DemoDataChip,
  EmptyState,
  ErrorRetry,
  Glass,
  LastUpdated,
  OfflineBanner,
  SegmentedControl,
  SkeletonCard,
  type TableColumn,
} from "@/components/ui";

const PriceLineChart = dynamic(
  () => import("@/components/ui/price-chart").then((m) => m.PriceLineChart),
  {
    ssr: false,
    loading: () => <SkeletonCard className="min-h-[260px]" />,
  }
);

const DEMO_CHART_DATA: ReadonlyArray<PriceChartPoint> = [
  { label: "Jul", price: 2290, rangeMin: 2210, rangeMax: 2360 },
  { label: "Aug", price: 2335, rangeMin: 2260, rangeMax: 2410 },
  { label: "Sep", price: 2380, rangeMin: 2300, rangeMax: 2450 },
  { label: "Oct", price: 2410, rangeMin: 2340, rangeMax: 2490 },
  { label: "Nov", price: 2455, rangeMin: 2380, rangeMax: 2535 },
  { label: "Dec", price: 2540, rangeMin: 2460, rangeMax: 2610 },
];

type MandiRow =
  TranslationDictionary["design"]["tableChartSamples"]["rows"][number];

export function DataAndMotionSections({ t }: { t: TranslationDictionary }) {
  const d = t.design;
  const [tab, setTab] = React.useState<"7d" | "1m" | "6m">("6m");
  const [retryCount, setRetryCount] = React.useState(0);

  const columns: ReadonlyArray<TableColumn<MandiRow>> = [
    { key: "mandi", header: d.tableChartSamples.colMandi, render: (r) => r.mandi },
    { key: "crop", header: d.tableChartSamples.colCrop, render: (r) => r.crop },
    {
      key: "rate",
      header: d.tableChartSamples.colRate,
      align: "right",
      render: (r) => <span className="font-semibold">{r.rate}</span>,
    },
    { key: "source", header: d.tableChartSamples.colSource, render: (r) => r.source },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* 8. Sample Table & Recharts Line Chart */}
      <Glass variant="frost" className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="eyebrow">{d.sections.tableChart}</p>
          <div className="flex flex-wrap items-center gap-2">
            <DemoDataChip label={d.badgeSamples.demo} />
            <LastUpdated
              prefix={d.badgeSamples.lastUpdatedPrefix}
              timestamp={d.badgeSamples.sampleTimestamp}
              source={d.badgeSamples.sampleSource}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-3 lg:col-span-5">
            <p className="font-display text-lg font-extrabold text-ink">
              {d.tableChartSamples.tableTitle}
            </p>
            <DataTable
              columns={columns}
              rows={d.tableChartSamples.rows}
              getRowKey={(row) => row.mandi}
            />
          </div>

          <Glass variant="clear" className="flex flex-col gap-3 p-4 lg:col-span-7">
            <p className="font-display text-lg font-extrabold text-ink">
              {d.tableChartSamples.chartTitle}
            </p>
            <PriceLineChart
              data={DEMO_CHART_DATA}
              height={230}
              rangeLabel={d.tableChartSamples.rangeLabel}
            />
          </Glass>
        </div>
      </Glass>

      {/* 9. States + 10. Motion Demos */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Glass variant="frost" className="flex flex-col gap-4 p-6 lg:col-span-6">
          <p className="eyebrow">{d.sections.states}</p>

          <div className="flex flex-col gap-3">
            <SkeletonCard />

            <EmptyState icon={Inbox} message={d.stateSamples.emptyText} />

            <ErrorRetry
              message={
                retryCount > 0
                  ? `${d.stateSamples.errorText} (${d.stateSamples.retryToast}: ${retryCount})`
                  : d.stateSamples.errorText
              }
              retryLabel={d.stateSamples.retryBtn}
              onRetry={() => setRetryCount((c) => c + 1)}
            />

            <OfflineBanner message={d.stateSamples.offlineText} />
          </div>
        </Glass>

        <Glass variant="frost" className="flex flex-col gap-5 p-6 lg:col-span-6">
          <p className="eyebrow">{d.sections.motion}</p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <Reveal key={idx} staggerIndex={idx}>
                <Glass variant="blue" className="p-4 text-center">
                  <p className="eyebrow">{d.motionSamples.staggerLabel}</p>
                  <p className="mt-1 font-display text-lg font-extrabold text-ink">
                    0{idx + 1}
                  </p>
                </Glass>
              </Reveal>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Glass variant="clear" className="flex flex-col gap-2 p-4">
              <p className="eyebrow">{d.motionSamples.countUpLabel}</p>
              <p className="key-number text-ink">
                ₹<CountUp value={2540} />
              </p>
            </Glass>

            <Glass
              variant="clear"
              className="relative flex flex-col justify-between gap-2 overflow-hidden p-4"
            >
              <p className="eyebrow">{d.motionSamples.blobLabel}</p>
              <div className="flex items-center justify-between gap-3">
                <MagneticButton>
                  <Button variant="primary" size="sm">
                    {d.motionSamples.magneticLabel}
                  </Button>
                </MagneticButton>
                <LiquidBlob className="h-20 w-20 shrink-0" />
              </div>
            </Glass>
          </div>

          <div className="flex flex-col gap-2">
            <p className="eyebrow">{d.motionSamples.tabsLabel}</p>
            <SegmentedControl
              layoutId="design-motion-tabs"
              ariaLabel={d.motionSamples.tabsLabel}
              value={tab}
              onChange={setTab}
              options={[
                { value: "7d", label: d.formSamples.periods.d7 },
                { value: "1m", label: d.formSamples.periods.m1 },
                { value: "6m", label: d.formSamples.periods.m6 },
              ]}
            />
          </div>
        </Glass>
      </div>
    </div>
  );
}
