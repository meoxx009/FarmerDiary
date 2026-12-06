import { describe, expect, it } from "vitest";
import { createSeededRng } from "@/lib/data/seed";
import {
  breakdown,
  compare,
  netPerQuintal,
  rupeeAllocationSegments,
  suggest,
} from "../index";

describe("C4 profit engine (breakdown, compare, suggest)", () => {
  it("computes the exact textbook receipt breakdown and agrees with netPerQuintal()", () => {
    const input = {
      price: 2000,
      quantity: 10,
      commissionPct: 0.02,
      mandiFeePct: 0.01,
      shrinkagePct: 0.01,
      tripTransportTotal: 1000,
      loadingPerQtl: 20,
      otherSellingPerQtl: 0,
      seasonCost: 12000,
    };

    const bd = breakdown(input);
    expect(bd.valid).toBe(true);
    if (!bd.valid) return;

    expect(bd.gross).toBe(20000);
    expect(bd.lines).toEqual([
      { key: "commission", amount: 400, pctOfGross: 2 },
      { key: "mandiFee", amount: 200, pctOfGross: 1 },
      { key: "shrinkage", amount: 200, pctOfGross: 1 },
      { key: "transport", amount: 1000, pctOfGross: 5 },
      { key: "loading", amount: 200, pctOfGross: 1 },
      { key: "otherSelling", amount: 0, pctOfGross: 0 },
    ]);
    expect(bd.totalSellingCharges).toBe(2000);
    expect(bd.netRealisation).toBe(18000);
    expect(bd.netPerQuintal).toBe(1800);
    expect(bd.profit).toBe(6000);
    expect(bd.profitMarginPct).toBe(30);
    expect(bd.returnOnSeasonCostPct).toBe(50);
    expect(bd.seasonCostEntered).toBe(true);

    // Must match legacy netPerQuintal() formula exactly
    expect(bd.netPerQuintal).toBe(
      netPerQuintal({
        price: input.price,
        commissionPct: input.commissionPct,
        mandiFeePct: input.mandiFeePct,
        shrinkagePct: input.shrinkagePct,
        transportPerQtl: input.tripTransportTotal / input.quantity,
        loadingPerQtl: input.loadingPerQtl,
        otherPerQtl: input.otherSellingPerQtl,
      })
    );
  });

  it("satisfies sum(lines) + netRealisation === gross across 200 random valid inputs", () => {
    const rng = createSeededRng("c4-property-test");

    for (let i = 0; i < 200; i += 1) {
      const price = Math.round((500 + rng() * 9500) * 100) / 100;
      const quantity = Math.round((0.5 + rng() * 250) * 100) / 100;
      const commissionPct = Math.round(rng() * 0.08 * 10000) / 10000;
      const mandiFeePct = Math.round(rng() * 0.05 * 10000) / 10000;
      const shrinkagePct = Math.round(rng() * 0.05 * 10000) / 10000;
      const tripTransportTotal = Math.round(rng() * 12000);
      const loadingPerQtl = Math.round(rng() * 60);
      const otherSellingPerQtl = Math.round(rng() * 50);
      const seasonCost = rng() < 0.2 ? 0 : Math.round(rng() * 80000);

      const bd = breakdown({
        price,
        quantity,
        commissionPct,
        mandiFeePct,
        shrinkagePct,
        tripTransportTotal,
        loadingPerQtl,
        otherSellingPerQtl,
        seasonCost,
      });

      expect(bd.valid).toBe(true);
      if (!bd.valid) continue;

      const lineSum = bd.lines.reduce((s, l) => s + l.amount, 0);
      expect(lineSum).toBeCloseTo(bd.totalSellingCharges, 6);
      expect(lineSum + bd.netRealisation).toBeCloseTo(bd.gross, 6);
      expect(bd.netPerQuintal).toBeCloseTo(
        netPerQuintal({
          price,
          commissionPct,
          mandiFeePct,
          shrinkagePct,
          transportPerQtl: tripTransportTotal / quantity,
          loadingPerQtl,
          otherPerQtl: otherSellingPerQtl,
        }),
        8
      );
      expect(Number.isFinite(bd.profit)).toBe(true);
      expect(Number.isFinite(bd.profitMarginPct)).toBe(true);
    }
  });

  it("guards quantity <= 0, price <= 0, negative inputs, and out-of-range percentages", () => {
    expect(breakdown({ price: 2000, quantity: 0 })).toEqual({
      valid: false,
      reason: "invalid_quantity",
    });
    expect(breakdown({ price: 0, quantity: 10 })).toEqual({
      valid: false,
      reason: "invalid_price",
    });
    expect(breakdown({ price: 2000, quantity: -5 })).toEqual({
      valid: false,
      reason: "invalid_quantity",
    });
    expect(
      breakdown({ price: 2000, quantity: 10, tripTransportTotal: -100 })
    ).toEqual({
      valid: false,
      reason: "negative_input",
    });
    expect(
      breakdown({ price: 2000, quantity: 10, commissionPct: 1.5 })
    ).toEqual({
      valid: false,
      reason: "invalid_percent",
    });
    expect(
      breakdown({
        price: 2000,
        quantity: 10,
        commissionPct: 0.6,
        mandiFeePct: 0.5,
      })
    ).toEqual({
      valid: false,
      reason: "invalid_percent",
    });
  });

  it("handles seasonCost=0 flags, lossWarning, similar threshold, single mode, and mainReason drivers", () => {
    // 1. seasonCost = 0 + single city mode
    const aNoCost = breakdown({ price: 2000, quantity: 10, seasonCost: 0 });
    expect(aNoCost.valid).toBe(true);
    if (!aNoCost.valid) return;
    expect(aNoCost.seasonCostEntered).toBe(false);
    expect(aNoCost.returnOnSeasonCostPct).toBeNull();

    expect(compare(aNoCost, null).mode).toBe("single");
    const singleSug = suggest(aNoCost, null);
    expect(singleSug).toMatchObject({
      kind: "single_only",
      beforeSeasonCost: true,
      lossWarning: false,
      profit: 20000,
    });

    // 2. Negative profit -> lossWarning: true
    const aLoss = breakdown({ price: 1500, quantity: 10, seasonCost: 25000 });
    const bLoss = breakdown({ price: 1800, quantity: 10, seasonCost: 25000 });
    const lossSug = suggest(aLoss, bLoss);
    expect(lossSug).toMatchObject({
      kind: "better",
      winner: "B",
      lossWarning: true,
      beforeSeasonCost: false,
      mainReason: "higherPrice",
      sameSeasonCost: true,
    });

    // 3. Tie within 2% -> similar
    const aTie = breakdown({ price: 2000, quantity: 10, seasonCost: 5000 });
    const bTie = breakdown({
      price: 2020,
      quantity: 10,
      tripTransportTotal: 50,
      seasonCost: 5000,
    });
    const comparedTie = compare(aTie, bTie);
    expect(comparedTie.mode).toBe("compare");
    if (comparedTie.mode === "compare") {
      expect(comparedTie.diffDrivenByPriceAndSellingOnly).toBe(true);
    }
    expect(suggest(aTie, bTie)).toMatchObject({
      kind: "similar",
      sameSeasonCost: true,
      minGainPct: 2,
    });

    // 4. Lower transport driver
    const aHighTransport = breakdown({
      price: 2200,
      quantity: 10,
      tripTransportTotal: 2500,
      seasonCost: 5000,
    });
    const bLowTransport = breakdown({
      price: 2200,
      quantity: 10,
      tripTransportTotal: 300,
      seasonCost: 5000,
    });
    expect(suggest(aHighTransport, bLowTransport)).toMatchObject({
      kind: "better",
      winner: "B",
      mainReason: "lowerTransport",
    });

    // 5. Lower fees & shrinkage driver
    const aHighFee = breakdown({
      price: 2500,
      quantity: 10,
      commissionPct: 0.05,
      mandiFeePct: 0.03,
      seasonCost: 5000,
    });
    const bLowFee = breakdown({
      price: 2500,
      quantity: 10,
      commissionPct: 0.01,
      mandiFeePct: 0.01,
      seasonCost: 5000,
    });
    expect(suggest(aHighFee, bLowFee)).toMatchObject({
      kind: "better",
      winner: "B",
      mainReason: "lowerFeesAndShrinkage",
    });

    // 6. profitDiffPct calculation (positive losing profit vs <= 0)
    const diffSug = suggest(aHighTransport, bLowTransport);
    expect(diffSug.kind).toBe("better");
    if (diffSug.kind === "better") {
      expect(diffSug.profitDiffPct).toBeCloseTo((2200 / 14500) * 100, 5);
    }
    if (lossSug.kind === "better") {
      expect(lossSug.profitDiffPct).toBeNull();
    }
  });

  it("computes rupeeAllocationSegments for profitable and loss scenarios without profit slice on loss", () => {
    const profitable = breakdown({
      price: 2000,
      quantity: 10,
      commissionPct: 0.02,
      mandiFeePct: 0.01,
      shrinkagePct: 0.01,
      tripTransportTotal: 1000,
      loadingPerQtl: 20,
      otherSellingPerQtl: 0,
      seasonCost: 12000,
    });
    expect(profitable.valid).toBe(true);
    if (profitable.valid) {
      expect(profitable.netRealisationPctOfGross).toBe(90);
      const alloc = rupeeAllocationSegments(profitable);
      expect(alloc.hasLoss).toBe(false);
      expect(alloc.lossPctOfGross).toBe(0);
      const profitSeg = alloc.segments.find((s) => s.key === "profit");
      expect(profitSeg?.pctOfGross).toBe(30);
      const totalBar = alloc.segments.reduce((s, seg) => s + seg.barWidthPct, 0);
      expect(totalBar).toBeCloseTo(100, 6);
    }

    const lossBd = breakdown({
      price: 1500,
      quantity: 10,
      tripTransportTotal: 1500,
      seasonCost: 18000,
    });
    expect(lossBd.valid).toBe(true);
    if (lossBd.valid) {
      const alloc = rupeeAllocationSegments(lossBd);
      expect(alloc.hasLoss).toBe(true);
      expect(alloc.lossPctOfGross).toBeCloseTo(30, 5);
      expect(alloc.segments.some((s) => s.key === "profit")).toBe(false);
      const totalBar = alloc.segments.reduce((s, seg) => s + seg.barWidthPct, 0);
      expect(totalBar).toBeCloseTo(100, 6);
    }
  });
});
