import type { DiaryCategory } from "@/lib/types";

export interface NetPerQuintalInput {
  price: number;
  commissionPct?: number;
  mandiFeePct?: number;
  shrinkagePct?: number;
  transportPerQtl?: number;
  loadingPerQtl?: number;
  otherPerQtl?: number;
}

export interface ProfitCalculationInput {
  price: number;
  quantity: number;
  commissionPct?: number;
  mandiFeePct?: number;
  shrinkagePct?: number;
  tripTransportTotal?: number;
  transportPerQtl?: number;
  loadingPerQtl?: number;
  /** Selling-side per-quintal expense (distinct from seasonCost) */
  otherPerQtl?: number;
  /** Total season-level diary cost */
  seasonCost?: number;
}

export interface ProfitBreakdown {
  validQuantity: boolean;
  transportPerQtl: number;
  netPerQuintal: number;
  grossRevenue: number;
  netRevenue: number;
  seasonCost: number;
  totalProfit: number;
}

export function computeTransportPerQtl(
  tripTransportTotal: number,
  quantity: number
): number {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return 0;
  }
  if (!Number.isFinite(tripTransportTotal) || tripTransportTotal < 0) {
    return 0;
  }
  return tripTransportTotal / quantity;
}

export function netPerQuintal({
  price,
  commissionPct = 0,
  mandiFeePct = 0,
  shrinkagePct = 0,
  transportPerQtl = 0,
  loadingPerQtl = 0,
  otherPerQtl = 0,
}: NetPerQuintalInput): number {
  const safePrice = Number.isFinite(price) ? price : 0;
  const pctDeduction = commissionPct + mandiFeePct + shrinkagePct;
  return (
    safePrice * (1 - pctDeduction) -
    transportPerQtl -
    loadingPerQtl -
    otherPerQtl
  );
}

export function computeTotalProfit(
  netPricePerQtl: number,
  quantity: number,
  seasonCost = 0
): number {
  const safeSeasonCost = Number.isFinite(seasonCost) ? seasonCost : 0;
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return -safeSeasonCost;
  }
  return netPricePerQtl * quantity - safeSeasonCost;
}

export function calculateProfitBreakdown(
  input: ProfitCalculationInput
): ProfitBreakdown {
  const validQuantity = Number.isFinite(input.quantity) && input.quantity > 0;
  const transportPerQtl =
    input.transportPerQtl !== undefined
      ? input.transportPerQtl
      : computeTransportPerQtl(input.tripTransportTotal ?? 0, input.quantity);

  const net = netPerQuintal({
    price: input.price,
    commissionPct: input.commissionPct,
    mandiFeePct: input.mandiFeePct,
    shrinkagePct: input.shrinkagePct,
    transportPerQtl,
    loadingPerQtl: input.loadingPerQtl,
    otherPerQtl: input.otherPerQtl,
  });

  const safeQty = validQuantity ? input.quantity : 0;
  const safeSeasonCost = Number.isFinite(input.seasonCost ?? 0)
    ? (input.seasonCost ?? 0)
    : 0;

  return {
    validQuantity,
    transportPerQtl,
    netPerQuintal: net,
    grossRevenue: input.price * safeQty,
    netRevenue: net * safeQty,
    seasonCost: safeSeasonCost,
    totalProfit: computeTotalProfit(net, input.quantity, safeSeasonCost),
  };
}

export type ChargeLineKey =
  | "commission"
  | "mandiFee"
  | "shrinkage"
  | "transport"
  | "loading"
  | "otherSelling";

export interface ChargeLine {
  key: ChargeLineKey;
  amount: number;
  pctOfGross: number;
}

export type SeasonCostByCategory = Partial<Record<DiaryCategory, number>>;

export interface CityInput {
  price: number;
  quantity: number;
  commissionPct?: number;
  mandiFeePct?: number;
  shrinkagePct?: number;
  tripTransportTotal?: number;
  loadingPerQtl?: number;
  otherSellingPerQtl?: number;
  seasonCost?: number;
  seasonCostByCategory?: SeasonCostByCategory;
}

export type InvalidBreakdownReason =
  | "invalid_quantity"
  | "invalid_price"
  | "invalid_percent"
  | "negative_input";

export interface InvalidBreakdown {
  valid: false;
  reason: InvalidBreakdownReason;
}

export interface ValidBreakdown {
  valid: true;
  price: number;
  quantity: number;
  gross: number;
  lines: ReadonlyArray<ChargeLine>;
  totalSellingCharges: number;
  totalSellingChargesPct: number;
  netRealisation: number;
  netRealisationPctOfGross: number;
  netPerQuintal: number;
  seasonCost: number;
  seasonCostPctOfGross: number;
  seasonCostByCategory?: SeasonCostByCategory;
  seasonCostEntered: boolean;
  profit: number;
  profitMarginPct: number;
  returnOnSeasonCostPct: number | null;
}

export type BreakdownResult = ValidBreakdown | InvalidBreakdown;

function isValidPct(v: number): boolean {
  return Number.isFinite(v) && v >= 0 && v <= 1;
}

function isValidNonNegative(v: number): boolean {
  return Number.isFinite(v) && v >= 0;
}

/**
 * Computes a complete receipt-style breakdown ledger for selling a crop at one city/mandi.
 * Keeps `netPerQuintal` algebraically identical to `netPerQuintal()`.
 */
export function breakdown(input: CityInput): BreakdownResult {
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return { valid: false, reason: "invalid_quantity" };
  }
  if (!Number.isFinite(input.price) || input.price <= 0) {
    return { valid: false, reason: "invalid_price" };
  }

  const commissionPct = input.commissionPct ?? 0;
  const mandiFeePct = input.mandiFeePct ?? 0;
  const shrinkagePct = input.shrinkagePct ?? 0;

  if (
    !isValidPct(commissionPct) ||
    !isValidPct(mandiFeePct) ||
    !isValidPct(shrinkagePct) ||
    commissionPct + mandiFeePct + shrinkagePct > 1
  ) {
    return { valid: false, reason: "invalid_percent" };
  }

  const tripTransportTotal = input.tripTransportTotal ?? 0;
  const loadingPerQtl = input.loadingPerQtl ?? 0;
  const otherSellingPerQtl = input.otherSellingPerQtl ?? 0;
  const seasonCost = input.seasonCost ?? 0;

  if (
    !isValidNonNegative(tripTransportTotal) ||
    !isValidNonNegative(loadingPerQtl) ||
    !isValidNonNegative(otherSellingPerQtl) ||
    !isValidNonNegative(seasonCost)
  ) {
    return { valid: false, reason: "negative_input" };
  }

  const gross = input.price * input.quantity;
  const toPct = (amount: number) => (gross > 0 ? (amount / gross) * 100 : 0);

  const rawLines: ReadonlyArray<{ key: ChargeLineKey; amount: number }> = [
    { key: "commission", amount: gross * commissionPct },
    { key: "mandiFee", amount: gross * mandiFeePct },
    { key: "shrinkage", amount: gross * shrinkagePct },
    { key: "transport", amount: tripTransportTotal },
    { key: "loading", amount: loadingPerQtl * input.quantity },
    { key: "otherSelling", amount: otherSellingPerQtl * input.quantity },
  ];

  const lines: ReadonlyArray<ChargeLine> = rawLines.map((item) => ({
    key: item.key,
    amount: item.amount,
    pctOfGross: toPct(item.amount),
  }));

  const totalSellingCharges = lines.reduce((sum, l) => sum + l.amount, 0);
  const netRealisation = gross - totalSellingCharges;
  const computedNetPerQuintal = netRealisation / input.quantity;
  const profit = netRealisation - seasonCost;
  const profitMarginPct = toPct(profit);
  const returnOnSeasonCostPct =
    seasonCost > 0 ? (profit / seasonCost) * 100 : null;

  return {
    valid: true,
    price: input.price,
    quantity: input.quantity,
    gross,
    lines,
    totalSellingCharges,
    totalSellingChargesPct: toPct(totalSellingCharges),
    netRealisation,
    netRealisationPctOfGross: toPct(netRealisation),
    netPerQuintal: computedNetPerQuintal,
    seasonCost,
    seasonCostPctOfGross: toPct(seasonCost),
    ...(input.seasonCostByCategory
      ? { seasonCostByCategory: input.seasonCostByCategory }
      : {}),
    seasonCostEntered: seasonCost > 0,
    profit,
    profitMarginPct,
    returnOnSeasonCostPct,
  };
}

export interface RupeeAllocationSegment {
  key: ChargeLineKey | "seasonCost" | "profit";
  amount: number;
  pctOfGross: number;
  barWidthPct: number;
}

export interface RupeeAllocationResult {
  segments: ReadonlyArray<RupeeAllocationSegment>;
  hasLoss: boolean;
  lossPctOfGross: number;
}

/**
 * Produces segments for the "Where each Rs 100 of sale went" stacked bar
 * directly from a `ValidBreakdown` so components perform zero math.
 */
export function rupeeAllocationSegments(
  bd: ValidBreakdown
): RupeeAllocationResult {
  const rawSegments: Array<{
    key: ChargeLineKey | "seasonCost" | "profit";
    amount: number;
    pctOfGross: number;
  }> = [];

  for (const line of bd.lines) {
    if (line.amount > 0) {
      rawSegments.push({
        key: line.key,
        amount: line.amount,
        pctOfGross: line.pctOfGross,
      });
    }
  }

  if (bd.seasonCost > 0) {
    rawSegments.push({
      key: "seasonCost",
      amount: bd.seasonCost,
      pctOfGross: bd.seasonCostPctOfGross,
    });
  }

  if (bd.profit > 0) {
    rawSegments.push({
      key: "profit",
      amount: bd.profit,
      pctOfGross: bd.profitMarginPct,
    });
    return {
      segments: rawSegments.map((seg) => ({
        ...seg,
        barWidthPct: Math.max(0, Math.min(100, seg.pctOfGross)),
      })),
      hasLoss: false,
      lossPctOfGross: 0,
    };
  }

  const hasLoss = bd.profit < 0;
  const totalCostPct = rawSegments.reduce((sum, s) => sum + s.pctOfGross, 0);
  const scale = totalCostPct > 0 ? 100 / totalCostPct : 0;

  return {
    segments: rawSegments.map((seg) => ({
      ...seg,
      barWidthPct: scale > 0 ? seg.pctOfGross * scale : 0,
    })),
    hasLoss,
    lossPctOfGross: hasLoss ? Math.abs(bd.profitMarginPct) : 0,
  };
}
