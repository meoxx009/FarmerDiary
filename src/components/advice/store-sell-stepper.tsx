"use client";

import * as React from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import type { DecisionOutcome } from "@/lib/types";
import { Glass } from "@/components/ui";

export interface StoreSellStepperProps {
  t: TranslationDictionary;
  storable: boolean | null;
  recommendedOutcome: DecisionOutcome;
  expectedAfterStorageMid: number | null;
  expectedAfterStorageLow: number | null;
  expectedAfterStorageHigh: number | null;
  currentNet: number;
  storageCostTotal: number;
  interestCost: number;
}

export function StoreSellStepper({
  t,
  storable,
  recommendedOutcome,
  expectedAfterStorageMid,
  expectedAfterStorageLow,
  expectedAfterStorageHigh,
  currentNet,
  storageCostTotal,
  interestCost,
}: StoreSellStepperProps) {
  const a = t.advicePage;
  const breakEven = Math.round(currentNet + storageCostTotal + interestCost);
  const expectedMid =
    expectedAfterStorageMid !== null ? Math.round(expectedAfterStorageMid) : null;
  const passesCondition =
    storable === true && expectedMid !== null && expectedMid > breakEven;

  return (
    <Glass variant="clear" className="border border-ink/12 p-4">
      <p className="text-sm font-bold text-ink">{a.stepperQuestion}</p>

      <ol className="mt-3 flex flex-col gap-2.5">
        {/* Step 1: Expected price after storage */}
        <li className="flex items-start gap-2.5 text-sm">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ink bg-white text-ink"
          >
            {expectedMid !== null ? (
              <Check className="h-3.5 w-3.5" strokeWidth={2} />
            ) : (
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <span className="font-medium text-ink-muted">
              {a.stepperExpectedAfterStorage}:{" "}
            </span>
            <span className="font-display font-bold tabular-nums text-ink">
              {expectedMid !== null &&
              expectedAfterStorageLow !== null &&
              expectedAfterStorageHigh !== null
                ? `₹${expectedMid.toLocaleString("en-IN")}/qtl (₹${Math.round(
                    expectedAfterStorageLow
                  ).toLocaleString("en-IN")}–₹${Math.round(
                    expectedAfterStorageHigh
                  ).toLocaleString("en-IN")})`
                : a.noDataText}
            </span>
          </div>
        </li>

        {/* Step 2: Current net + storage cost + interest */}
        <li className="flex items-start gap-2.5 text-sm">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ink bg-white text-ink"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <span className="font-medium text-ink-muted">
              {a.stepperBreakEven}:{" "}
            </span>
            <span className="font-display font-bold tabular-nums text-ink">
              ₹{Math.round(currentNet).toLocaleString("en-IN")} + ₹
              {Math.round(storageCostTotal).toLocaleString("en-IN")} + ₹
              {Math.round(interestCost).toLocaleString("en-IN")} = ₹
              {breakEven.toLocaleString("en-IN")}/qtl
            </span>
          </div>
        </li>

        {/* Step 3: Verdict (ink tick / cross only) */}
        <li className="flex items-start gap-2.5 border-t border-ink/10 pt-2.5 text-sm">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ink bg-white text-ink"
          >
            {passesCondition ? (
              <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
            ) : (
              <X className="h-3.5 w-3.5" strokeWidth={2.2} />
            )}
          </span>
          <span className="font-semibold text-ink">
            {!storable
              ? a.stepperPerishableLabel
              : passesCondition
                ? a.stepperPassLabel
                : a.stepperFailLabel}
          </span>
        </li>
      </ol>

      {recommendedOutcome === "STORE" && (
        <div className="mt-3 pt-1">
          <Link
            href="/warehouse"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink bg-lime px-4 py-2 text-sm font-semibold text-ink transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <span>{a.nearbyWarehousesLink}</span>
          </Link>
        </div>
      )}
    </Glass>
  );
}
