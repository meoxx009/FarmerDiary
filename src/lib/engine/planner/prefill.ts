import yieldReferenceRaw from "@/data/yield-reference.json";
import { resolveCropId } from "@/lib/data/crops";
import { aggregateSeasonExpenses } from "@/lib/engine/diary";
import type { Expense, Season } from "@/lib/types";
import type { DiaryCropPrefill, YieldReferenceEntry } from "./types";

interface YieldReferenceFile {
  note?: string;
  entries?: ReadonlyArray<YieldReferenceEntry>;
}

/**
 * Extracts per-acre yield and cost prefills from recorded/completed Dexie diary
 * seasons for a crop. Tagged "from your diary"; never invents missing fields.
 */
export function extractDiaryPrefills(
  seasons: ReadonlyArray<Season>,
  expenses: ReadonlyArray<Expense>,
  cropIds?: ReadonlyArray<string>
): Map<string, DiaryCropPrefill> {
  const filterSet = cropIds
    ? new Set(cropIds.map((id) => resolveCropId(id)))
    : null;
  const result = new Map<string, DiaryCropPrefill>();

  // Sort newest seasons first when createdAt exists
  const sortedSeasons = [...seasons].sort((a, b) =>
    (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
  );

  for (const season of sortedSeasons) {
    const cropId = resolveCropId(season.crop);
    if (filterSet && !filterSet.has(cropId)) continue;
    if (result.has(cropId)) continue;

    const area = season.areaAcres;
    if (typeof area !== "number" || !Number.isFinite(area) || area <= 0) {
      continue;
    }

    const seasonExpenses = expenses.filter((e) => e.seasonId === season.id);
    const agg = aggregateSeasonExpenses(seasonExpenses);
    const totalCost =
      seasonExpenses.length > 0 ? agg.totalSpent : season.totalSeasonCost;

    const hasValidCost =
      typeof totalCost === "number" &&
      Number.isFinite(totalCost) &&
      totalCost >= 0;
    const hasValidYield =
      typeof season.expectedYieldQtl === "number" &&
      Number.isFinite(season.expectedYieldQtl) &&
      season.expectedYieldQtl > 0;

    if (!hasValidCost && !hasValidYield) continue;

    const prefill: DiaryCropPrefill = {
      cropId,
      seasonName: season.name,
      tag: "from your diary",
    };

    if (hasValidYield && season.expectedYieldQtl !== undefined) {
      prefill.expectedYieldPerAcre = Number(
        (season.expectedYieldQtl / area).toFixed(2)
      );
      prefill.yieldSource = "diary";
    }

    if (hasValidCost) {
      prefill.costPerAcre = Math.round(totalCost / area);
      prefill.costSource = "diary";
    }

    result.set(cropId, prefill);
  }

  return result;
}

/**
 * Reads optional official yield reference entries from `src/data/yield-reference.json`.
 * Empty by default -> returns null cleanly.
 */
export function getYieldReference(
  cropId: string,
  state?: string,
  district?: string
): YieldReferenceEntry | null {
  const parsed = yieldReferenceRaw as YieldReferenceFile;
  const entries = parsed.entries ?? [];
  if (entries.length === 0) return null;

  const targetCrop = resolveCropId(cropId);
  const normState = state?.trim().toLowerCase();
  const normDistrict = district?.trim().toLowerCase();

  return (
    entries.find(
      (e) =>
        resolveCropId(e.cropId) === targetCrop &&
        (!normState || !e.state || e.state.toLowerCase() === normState) &&
        (!normDistrict ||
          !e.district ||
          e.district.toLowerCase() === normDistrict)
    ) ?? null
  );
}
