import type { ConfidenceLevel, Crop, Decision } from "@/lib/types";

export interface MandiNetOption {
  name: string;
  netPerQuintal: number;
}

export interface StorageForecastSummary {
  low: number;
  mid: number;
  high: number;
  confidence: ConfidenceLevel;
  reason: string;
}

export interface DecisionInput {
  crop: Pick<Crop, "id" | "storable"> & { perishable?: boolean | null };
  quantity: number;
  currentMandi: MandiNetOption;
  otherMandis: ReadonlyArray<MandiNetOption>;
  forecastAfterStorage: StorageForecastSummary | null;
  storageCostPerQtl?: number;
  storageMonths?: number;
  /** User-editable annual interest rate assumption (decimal, default 0.07 = 7% p.a.) */
  annualInterestRate?: number;
  /** Minimum relative gain over current mandi net price to suggest another mandi (default 0.02 = 2%) */
  minGainPct?: number;
}

export function evaluateDecision(input: DecisionInput): Decision {
  const annualRate = input.annualInterestRate ?? 0.07;
  const minGainPct = input.minGainPct ?? 0.02;
  const storageCostPerQtl = input.storageCostPerQtl ?? 0;
  const storageMonths = input.storageMonths ?? 1;
  const currentNet = input.currentMandi.netPerQuintal;

  const baseAssumptions: string[] = [
    `Interest assumption: ${(annualRate * 100).toFixed(1)}% p.a. (user-editable)`,
    `Min mandi switch gain: ${(minGainPct * 100).toFixed(1)}% over ${input.currentMandi.name}`,
  ];

  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return {
      outcome: "SELL_NOW",
      expectedRange: { low: currentNet, high: currentNet },
      confidence: "Low",
      reason: "Quantity is 0 or invalid; enter quantity > 0 quintals to compare options.",
      assumptions: baseAssumptions,
    };
  }

  // 1. Rank other mandis by netPerQuintal descending
  const sortedOthers = [...input.otherMandis].sort(
    (a, b) => b.netPerQuintal - a.netPerQuintal
  );
  const bestOther = sortedOthers[0];
  const minGainAmount = Math.max(0, currentNet) * minGainPct;

  if (bestOther && bestOther.netPerQuintal > currentNet + minGainAmount) {
    const diff = Math.round(bestOther.netPerQuintal - currentNet);
    return {
      outcome: "SELL_AT_OTHER_MANDI",
      targetMandi: bestOther.name,
      expectedRange: {
        low: Math.round(bestOther.netPerQuintal),
        high: Math.round(bestOther.netPerQuintal),
      },
      confidence: "High",
      reason: `${bestOther.name} nets ~₹${diff}/qtl more than ${input.currentMandi.name} after transport and fees.`,
      assumptions: baseAssumptions,
    };
  }

  // 2. Store test: storable === null / false or perishable === true NEVER returns STORE
  if (
    input.crop.storable === null ||
    input.crop.storable === undefined ||
    input.crop.storable === false ||
    input.crop.perishable === true
  ) {
    return {
      outcome: "SELL_NOW",
      expectedRange: { low: Math.round(currentNet), high: Math.round(currentNet) },
      confidence: "Medium",
      reason: "Storage suitability not verified for this crop",
      assumptions: baseAssumptions,
    };
  }

  if (input.forecastAfterStorage) {
    const interestCost = Math.max(0, currentNet) * annualRate * (storageMonths / 12);
    const breakEvenAfterStorage = currentNet + storageCostPerQtl + interestCost;
    const storageAssumptions = [
      ...baseAssumptions,
      `Storage cost: ₹${storageCostPerQtl}/qtl for ${storageMonths} month(s)`,
      `Implied interest carry: ₹${interestCost.toFixed(1)}/qtl`,
    ];

    // 3. Mid-pass vs low-pass confidence rule
    if (input.forecastAfterStorage.mid > breakEvenAfterStorage) {
      const passesOnLow = input.forecastAfterStorage.low > breakEvenAfterStorage;
      const confidence: ConfidenceLevel = passesOnLow
        ? input.forecastAfterStorage.confidence
        : "Low";

      return {
        outcome: "STORE",
        expectedRange: {
          low: Math.round(input.forecastAfterStorage.low),
          high: Math.round(input.forecastAfterStorage.high),
        },
        confidence,
        reason: passesOnLow
          ? `Expected range (₹${Math.round(input.forecastAfterStorage.low)}–₹${Math.round(input.forecastAfterStorage.high)}) exceeds break-even ₹${Math.round(breakEvenAfterStorage)}/qtl.`
          : `Mid forecast exceeds break-even ₹${Math.round(breakEvenAfterStorage)}/qtl, but range low falls below it.`,
        assumptions: storageAssumptions,
      };
    }

    return {
      outcome: "SELL_NOW",
      expectedRange: {
        low: Math.round(input.forecastAfterStorage.low),
        high: Math.round(input.forecastAfterStorage.high),
      },
      confidence: input.forecastAfterStorage.confidence,
      reason: `Expected post-storage mid ₹${Math.round(input.forecastAfterStorage.mid)}/qtl does not beat break-even ₹${Math.round(breakEvenAfterStorage)}/qtl.`,
      assumptions: storageAssumptions,
    };
  }

  return {
    outcome: "SELL_NOW",
    expectedRange: { low: Math.round(currentNet), high: Math.round(currentNet) },
    confidence: "Low",
    reason: "Abhi data nahi mila for storage forecast; current mandi rate is shown.",
    assumptions: baseAssumptions,
  };
}
