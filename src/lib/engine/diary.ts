import type {
  DiaryCategory,
  Expense,
  ExpenseCategory,
  Season,
  SeasonType,
} from "../types";

export const DIARY_CATEGORIES: ReadonlyArray<DiaryCategory> = [
  "cultivation",
  "sowing",
  "harvesting",
  "fertilizer",
  "other",
];

export interface CategoryTotalShare {
  category: DiaryCategory;
  amount: number;
  percentage: number;
}

export interface SeasonAggregation {
  totalSpent: number;
  entryCount: number;
  byCategory: Record<DiaryCategory, number>;
  categoryShares: ReadonlyArray<CategoryTotalShare>;
  costPerQuintal: number | null;
}

export interface DiaryBackupPayload {
  version: 1;
  exportedAt: string;
  seasons: ReadonlyArray<Season>;
  expenses: ReadonlyArray<Expense>;
}

/**
 * Normalizes canonical or legacy expense categories into the five Diary buckets.
 */
export function normalizeDiaryCategory(category: ExpenseCategory): DiaryCategory {
  if (category === "cultivation" || category === "irrigation") {
    return "cultivation";
  }
  if (category === "sowing" || category === "seed") {
    return "sowing";
  }
  if (category === "harvesting" || category === "labour") {
    return "harvesting";
  }
  if (category === "fertilizer") {
    return "fertilizer";
  }
  return "other";
}

/**
 * Aggregates expense entries by Diary category, computes season total and cost/quintal.
 */
export function aggregateSeasonExpenses(
  entries: ReadonlyArray<Expense>,
  expectedYieldQtl?: number
): SeasonAggregation {
  const byCategory: Record<DiaryCategory, number> = {
    cultivation: 0,
    sowing: 0,
    harvesting: 0,
    fertilizer: 0,
    other: 0,
  };

  let entryCount = 0;
  for (const item of entries) {
    if (!Number.isFinite(item.amount) || item.amount <= 0) {
      continue;
    }
    const bucket = normalizeDiaryCategory(item.category);
    byCategory[bucket] += item.amount;
    entryCount += 1;
  }

  const totalSpent = DIARY_CATEGORIES.reduce(
    (sum, cat) => sum + byCategory[cat],
    0
  );

  const categoryShares: CategoryTotalShare[] = DIARY_CATEGORIES.map(
    (category) => {
      const amount = byCategory[category];
      const percentage =
        totalSpent > 0 ? Math.round((amount / totalSpent) * 1000) / 10 : 0;
      return { category, amount, percentage };
    }
  );

  const validYield =
    typeof expectedYieldQtl === "number" &&
    Number.isFinite(expectedYieldQtl) &&
    expectedYieldQtl > 0;

  const costPerQuintal = validYield
    ? Math.round((totalSpent / expectedYieldQtl) * 100) / 100
    : null;

  return {
    totalSpent,
    entryCount,
    byCategory,
    categoryShares,
    costPerQuintal,
  };
}

/**
 * Serializes local seasons and entries into a portable versioned JSON string.
 */
export function serializeDiaryBackup(
  seasons: ReadonlyArray<Season>,
  expenses: ReadonlyArray<Expense>
): string {
  const payload: DiaryBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    seasons,
    expenses,
  };
  return JSON.stringify(payload, null, 2);
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSeasonType(value: unknown): value is SeasonType {
  return value === "kharif" || value === "rabi" || value === "zaid";
}

function isExpenseCategory(value: unknown): value is ExpenseCategory {
  return (
    value === "cultivation" ||
    value === "sowing" ||
    value === "harvesting" ||
    value === "fertilizer" ||
    value === "other" ||
    value === "seed" ||
    value === "pesticide" ||
    value === "labour" ||
    value === "irrigation" ||
    value === "transport"
  );
}

/**
 * Parses and validates an imported JSON diary backup without unsafe casts.
 */
export function parseDiaryBackupJson(raw: string): DiaryBackupPayload | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObjectRecord(parsed)) return null;
    if (!Array.isArray(parsed.seasons) || !Array.isArray(parsed.expenses)) {
      return null;
    }

    const seasons: Season[] = [];
    for (const item of parsed.seasons) {
      if (!isObjectRecord(item)) return null;
      if (
        typeof item.id !== "string" ||
        typeof item.name !== "string" ||
        typeof item.crop !== "string" ||
        typeof item.year !== "string" ||
        typeof item.totalSeasonCost !== "number"
      ) {
        return null;
      }
      seasons.push({
        id: item.id,
        name: item.name,
        crop: item.crop,
        seasonType: isSeasonType(item.seasonType) ? item.seasonType : "rabi",
        year: item.year,
        areaAcres:
          typeof item.areaAcres === "number" && Number.isFinite(item.areaAcres)
            ? item.areaAcres
            : undefined,
        expectedYieldQtl:
          typeof item.expectedYieldQtl === "number" &&
          Number.isFinite(item.expectedYieldQtl)
            ? item.expectedYieldQtl
            : undefined,
        totalSeasonCost: item.totalSeasonCost,
        createdAt:
          typeof item.createdAt === "string" ? item.createdAt : undefined,
      });
    }

    const expenses: Expense[] = [];
    for (const item of parsed.expenses) {
      if (!isObjectRecord(item)) return null;
      if (
        typeof item.id !== "string" ||
        typeof item.seasonId !== "string" ||
        typeof item.crop !== "string" ||
        !isExpenseCategory(item.category) ||
        typeof item.amount !== "number" ||
        !Number.isFinite(item.amount) ||
        item.amount < 0 ||
        typeof item.date !== "string"
      ) {
        return null;
      }
      expenses.push({
        id: item.id,
        seasonId: item.seasonId,
        crop: item.crop,
        category: item.category,
        amount: item.amount,
        date: item.date,
        note: typeof item.note === "string" ? item.note : undefined,
      });
    }

    return {
      version: 1,
      exportedAt:
        typeof parsed.exportedAt === "string"
          ? parsed.exportedAt
          : new Date().toISOString(),
      seasons,
      expenses,
    };
  } catch {
    return null;
  }
}
