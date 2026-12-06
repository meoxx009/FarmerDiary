"use client";

import * as React from "react";
import { Gauge } from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import type { BacktestResult } from "@/lib/engine";
import { Button, Glass } from "@/components/ui";

export interface AccuracyPanelProps {
  t: TranslationDictionary;
  backtestResult: BacktestResult | null;
  windowPointCount: number;
  hasHistory: boolean;
  onRunBacktest: () => void;
}

export function AccuracyPanel({
  t,
  backtestResult,
  windowPointCount,
  hasHistory,
  onRunBacktest,
}: AccuracyPanelProps) {
  const a = t.advicePage;
  const measured =
    backtestResult !== null && backtestResult.mape !== null;

  return (
    <Glass variant="clear" className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
            <Gauge className="h-5 w-5 text-ink" strokeWidth={1.5} />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              {a.accuracyTitle}
            </h2>
            {!measured ? (
              <p className="mt-1 text-sm font-medium text-ink-muted">
                {a.accuracyNotMeasured}
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-ink-muted">{a.accuracyMapeLabel}</p>
                  <p className="font-display text-xl font-extrabold tabular-nums text-ink">
                    {backtestResult.mape}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">
                    {a.accuracyChecksLabel}
                  </p>
                  <p className="font-display text-xl font-bold tabular-nums text-ink">
                    {backtestResult.evaluatedOrigins}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">
                    {a.accuracyWindowLabel}
                  </p>
                  <p className="font-display text-base font-bold tabular-nums text-ink">
                    {windowPointCount} days (7d step)
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          disabled={!hasHistory}
          onClick={onRunBacktest}
        >
          {measured ? a.accuracyRerunBtn : a.accuracyRunBtn}
        </Button>
      </div>
    </Glass>
  );
}
