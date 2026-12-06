import { describe, expect, it } from "vitest";
import type { Expense, Season } from "../../types";
import {
  aggregateSeasonExpenses,
  normalizeDiaryCategory,
  parseDiaryBackupJson,
  serializeDiaryBackup,
} from "../diary";

describe("engine/diary", () => {
  it("normalizes canonical and legacy expense categories cleanly", () => {
    expect(normalizeDiaryCategory("cultivation")).toBe("cultivation");
    expect(normalizeDiaryCategory("irrigation")).toBe("cultivation");
    expect(normalizeDiaryCategory("sowing")).toBe("sowing");
    expect(normalizeDiaryCategory("seed")).toBe("sowing");
    expect(normalizeDiaryCategory("harvesting")).toBe("harvesting");
    expect(normalizeDiaryCategory("labour")).toBe("harvesting");
    expect(normalizeDiaryCategory("fertilizer")).toBe("fertilizer");
    expect(normalizeDiaryCategory("pesticide")).toBe("other");
    expect(normalizeDiaryCategory("transport")).toBe("other");
    expect(normalizeDiaryCategory("other")).toBe("other");
  });

  it("aggregates expenses by category, totalSpent, and costPerQuintal", () => {
    const entries: Expense[] = [
      {
        id: "e1",
        seasonId: "s1",
        crop: "wheat",
        category: "cultivation",
        amount: 3200,
        date: "2026-11-01",
      },
      {
        id: "e2",
        seasonId: "s1",
        crop: "wheat",
        category: "sowing",
        amount: 2400,
        date: "2026-11-05",
      },
      {
        id: "e3",
        seasonId: "s1",
        crop: "wheat",
        category: "fertilizer",
        amount: 1800,
        date: "2026-11-20",
      },
      {
        id: "e4",
        seasonId: "s1",
        crop: "wheat",
        category: "harvesting",
        amount: 4600,
        date: "2027-03-15",
      },
      {
        id: "e5",
        seasonId: "s1",
        crop: "wheat",
        category: "other",
        amount: 1000,
        date: "2027-03-20",
      },
      {
        id: "e6",
        seasonId: "s1",
        crop: "wheat",
        category: "irrigation",
        amount: 2000,
        date: "2026-12-10",
      },
    ];

    const summary = aggregateSeasonExpenses(entries, 30);
    expect(summary.totalSpent).toBe(15000);
    expect(summary.entryCount).toBe(6);
    expect(summary.byCategory.cultivation).toBe(5200);
    expect(summary.byCategory.sowing).toBe(2400);
    expect(summary.byCategory.harvesting).toBe(4600);
    expect(summary.byCategory.fertilizer).toBe(1800);
    expect(summary.byCategory.other).toBe(1000);
    expect(summary.costPerQuintal).toBe(500);
  });

  it("returns null costPerQuintal when yield is omitted or non-positive", () => {
    const entries: Expense[] = [
      {
        id: "e1",
        seasonId: "s1",
        crop: "wheat",
        category: "fertilizer",
        amount: 4000,
        date: "2026-11-10",
      },
    ];

    expect(aggregateSeasonExpenses(entries).costPerQuintal).toBeNull();
    expect(aggregateSeasonExpenses(entries, 0).costPerQuintal).toBeNull();
    expect(aggregateSeasonExpenses([], 25).totalSpent).toBe(0);
    expect(aggregateSeasonExpenses([], 25).costPerQuintal).toBe(0);
  });

  it("ignores negative or non-finite entry amounts during aggregation", () => {
    const entries: Expense[] = [
      {
        id: "e1",
        seasonId: "s1",
        crop: "onion",
        category: "sowing",
        amount: 2500,
        date: "2026-07-01",
      },
      {
        id: "e2",
        seasonId: "s1",
        crop: "onion",
        category: "other",
        amount: -500,
        date: "2026-07-02",
      },
      {
        id: "e3",
        seasonId: "s1",
        crop: "onion",
        category: "fertilizer",
        amount: Number.NaN,
        date: "2026-07-03",
      },
    ];

    const summary = aggregateSeasonExpenses(entries, 10);
    expect(summary.totalSpent).toBe(2500);
    expect(summary.entryCount).toBe(1);
    expect(summary.costPerQuintal).toBe(250);
  });

  it("serializes and validates diary JSON backups", () => {
    const seasons: Season[] = [
      {
        id: "season-1",
        name: "Rabi 2026",
        crop: "wheat",
        seasonType: "rabi",
        year: "2026",
        areaAcres: 2.5,
        expectedYieldQtl: 30,
        totalSeasonCost: 3200,
      },
    ];
    const expenses: Expense[] = [
      {
        id: "exp-1",
        seasonId: "season-1",
        crop: "wheat",
        category: "cultivation",
        amount: 3200,
        date: "2026-11-01",
        note: "Tractor ploughing",
      },
    ];

    const json = serializeDiaryBackup(seasons, expenses);
    const parsed = parseDiaryBackupJson(json);
    expect(parsed).not.toBeNull();
    expect(parsed?.seasons).toHaveLength(1);
    expect(parsed?.expenses).toHaveLength(1);
    expect(parsed?.seasons[0].seasonType).toBe("rabi");

    expect(parseDiaryBackupJson("{bad json")).toBeNull();
    expect(parseDiaryBackupJson('{"seasons":"invalid"}')).toBeNull();
  });
});
