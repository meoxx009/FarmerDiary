import type {
  BreakdownResult,
  ChargeLineKey,
  InvalidBreakdownReason,
  ValidBreakdown,
} from "./netPrice";

export interface CompareSingleResult {
  mode: "single";
  a: ValidBreakdown;
}

export interface CompareTwoResult {
  mode: "compare";
  a: ValidBreakdown;
  b: ValidBreakdown;
  /** b.profit - a.profit (positive means B yields higher profit) */
  profitDiff: number;
  /** b.netPerQuintal - a.netPerQuintal */
  netPerQuintalDiff: number;
  /** b.profitMarginPct - a.profitMarginPct */
  marginPctPointsDiff: number;
  sameSeasonCost: boolean;
  /** True when seasonCost matches so the profit difference is purely from price and selling charges. */
  diffDrivenByPriceAndSellingOnly: boolean;
  componentDiffs: {
    /** b.gross - a.gross */
    grossDiff: number;
    /** b.transport - a.transport */
    transportDiff: number;
    /** b.(commission+mandiFee+shrinkage+loading+otherSelling) - a.(...) */
    feesAndShrinkageDiff: number;
  };
}

export interface CompareInvalidResult {
  mode: "invalid";
  reason: InvalidBreakdownReason;
}

export type CompareResult =
  | CompareSingleResult
  | CompareTwoResult
  | CompareInvalidResult;

export type SuggestionReasonKey =
  | "higherPrice"
  | "lowerTransport"
  | "lowerFeesAndShrinkage";

export interface SingleSuggestion {
  kind: "single_only";
  profit: number;
  netRealisation: number;
  netPerQuintal: number;
  profitMarginPct: number;
  returnOnSeasonCostPct: number | null;
  lossWarning: boolean;
  beforeSeasonCost: boolean;
}

export interface SimilarSuggestion {
  kind: "similar";
  profitDiff: number;
  netPerQuintalDiff: number;
  minGainPct: number;
  sameSeasonCost: boolean;
  lossWarning: boolean;
  beforeSeasonCost: boolean;
}

export interface BetterSuggestion {
  kind: "better";
  winner: "A" | "B";
  profitDiff: number;
  profitDiffPct: number | null;
  netPerQuintalDiff: number;
  winnerProfit: number;
  mainReason: SuggestionReasonKey;
  sameSeasonCost: boolean;
  lossWarning: boolean;
  beforeSeasonCost: boolean;
}

export interface InvalidSuggestion {
  kind: "invalid";
  reason: InvalidBreakdownReason;
}

export type ProfitSuggestion =
  | SingleSuggestion
  | SimilarSuggestion
  | BetterSuggestion
  | InvalidSuggestion;

function getLineAmount(bd: ValidBreakdown, key: ChargeLineKey): number {
  return bd.lines.find((l) => l.key === key)?.amount ?? 0;
}

function getFeesAndShrinkageTotal(bd: ValidBreakdown): number {
  return (
    getLineAmount(bd, "commission") +
    getLineAmount(bd, "mandiFee") +
    getLineAmount(bd, "shrinkage") +
    getLineAmount(bd, "loading") +
    getLineAmount(bd, "otherSelling")
  );
}

/**
 * Compares City A breakdown against optional City B breakdown (`null` = single-city mode).
 */
export function compare(
  a: BreakdownResult,
  b: BreakdownResult | null
): CompareResult {
  if (!a.valid) {
    return { mode: "invalid", reason: a.reason };
  }
  if (b === null) {
    return { mode: "single", a };
  }
  if (!b.valid) {
    return { mode: "invalid", reason: b.reason };
  }

  const sameSeasonCost = Math.abs(a.seasonCost - b.seasonCost) < 1e-6;
  const transportA = getLineAmount(a, "transport");
  const transportB = getLineAmount(b, "transport");
  const feesA = getFeesAndShrinkageTotal(a);
  const feesB = getFeesAndShrinkageTotal(b);

  return {
    mode: "compare",
    a,
    b,
    profitDiff: b.profit - a.profit,
    netPerQuintalDiff: b.netPerQuintal - a.netPerQuintal,
    marginPctPointsDiff: b.profitMarginPct - a.profitMarginPct,
    sameSeasonCost,
    diffDrivenByPriceAndSellingOnly: sameSeasonCost,
    componentDiffs: {
      grossDiff: b.gross - a.gross,
      transportDiff: transportB - transportA,
      feesAndShrinkageDiff: feesB - feesA,
    },
  };
}

/**
 * Produces a structured, i18n-ready suggestion comparing City A vs optional City B.
 */
export function suggest(
  a: BreakdownResult,
  b: BreakdownResult | null,
  options: { minGainPct?: number } = {}
): ProfitSuggestion {
  const compared = compare(a, b);
  if (compared.mode === "invalid") {
    return { kind: "invalid", reason: compared.reason };
  }

  if (compared.mode === "single") {
    return {
      kind: "single_only",
      profit: compared.a.profit,
      netRealisation: compared.a.netRealisation,
      netPerQuintal: compared.a.netPerQuintal,
      profitMarginPct: compared.a.profitMarginPct,
      returnOnSeasonCostPct: compared.a.returnOnSeasonCostPct,
      lossWarning: compared.a.profit < 0,
      beforeSeasonCost: !compared.a.seasonCostEntered,
    };
  }

  const minGainPct =
    options.minGainPct !== undefined &&
    Number.isFinite(options.minGainPct) &&
    options.minGainPct >= 0
      ? options.minGainPct
      : 2;

  const { a: bdA, b: bdB, sameSeasonCost } = compared;
  const absProfitDiff = Math.abs(bdB.profit - bdA.profit);
  const absNetQtlDiff = Math.abs(bdB.netPerQuintal - bdA.netPerQuintal);
  const maxAbsNet = Math.max(
    Math.abs(bdA.netRealisation),
    Math.abs(bdB.netRealisation)
  );
  const threshold = (minGainPct / 100) * maxAbsNet;

  if (absProfitDiff < threshold) {
    const bestProfit = Math.max(bdA.profit, bdB.profit);
    return {
      kind: "similar",
      profitDiff: absProfitDiff,
      netPerQuintalDiff: absNetQtlDiff,
      minGainPct,
      sameSeasonCost,
      lossWarning: bestProfit < 0,
      beforeSeasonCost: !bdA.seasonCostEntered && !bdB.seasonCostEntered,
    };
  }

  const winner: "A" | "B" = bdB.profit >= bdA.profit ? "B" : "A";
  const winBd = winner === "A" ? bdA : bdB;
  const loseBd = winner === "A" ? bdB : bdA;

  const priceAdvantage = winBd.gross - loseBd.gross;
  const transportAdvantage =
    getLineAmount(loseBd, "transport") - getLineAmount(winBd, "transport");
  const feesAdvantage =
    getFeesAndShrinkageTotal(loseBd) - getFeesAndShrinkageTotal(winBd);

  let mainReason: SuggestionReasonKey = "higherPrice";
  if (
    transportAdvantage > priceAdvantage &&
    transportAdvantage >= feesAdvantage
  ) {
    mainReason = "lowerTransport";
  } else if (
    feesAdvantage > priceAdvantage &&
    feesAdvantage > transportAdvantage
  ) {
    mainReason = "lowerFeesAndShrinkage";
  }

  const profitDiffPct =
    loseBd.profit > 0 ? (absProfitDiff / loseBd.profit) * 100 : null;

  return {
    kind: "better",
    winner,
    profitDiff: absProfitDiff,
    profitDiffPct,
    netPerQuintalDiff: absNetQtlDiff,
    winnerProfit: winBd.profit,
    mainReason,
    sameSeasonCost,
    lossWarning: winBd.profit < 0,
    beforeSeasonCost: !winBd.seasonCostEntered,
  };
}
