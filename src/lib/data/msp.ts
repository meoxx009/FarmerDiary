import mspList from "../../../data/msp.json";
import type { MspRecord } from "@/lib/types";

interface RawMspEntry {
  cropId: string;
  nameEn?: string;
  season: string;
  marketingYear: string;
  pricePerQtl: number | null;
  source?: string;
  sourceUrl?: string;
  verifiedOn?: string;
}

const mspMap: Record<string, MspRecord> = {};
for (const entry of mspList as ReadonlyArray<RawMspEntry>) {
  const key = entry.cropId.trim().toLowerCase();
  const seasonLabel = entry.marketingYear || entry.season || "N/A";
  const hasPrice =
    typeof entry.pricePerQtl === "number" && Number.isFinite(entry.pricePerQtl);
  mspMap[key] = {
    crop: entry.cropId,
    season: seasonLabel,
    pricePerQuintal: hasPrice ? entry.pricePerQtl : null,
    source: entry.source || entry.sourceUrl || "CACP / PIB",
    note: hasPrice
      ? `Official Minimum Support Price (${seasonLabel})`
      : "Abhi data nahi mila",
  };
}

export const MSP_UNAVAILABLE_TEXT = "Abhi data nahi mila";

export function getMspForCrop(crop: string): MspRecord | null {
  const key = crop.trim().toLowerCase();
  return mspMap[key] ?? null;
}

export function getMspDisplay(crop: string): {
  pricePerQuintal: number | null;
  label: string;
  source: string;
} {
  const rec = getMspForCrop(crop);
  if (!rec || rec.pricePerQuintal === null) {
    return {
      pricePerQuintal: null,
      label: MSP_UNAVAILABLE_TEXT,
      source: rec?.source || "CACP / PIB",
    };
  }
  return {
    pricePerQuintal: rec.pricePerQuintal,
    label: `₹${rec.pricePerQuintal.toLocaleString("en-IN")}/qtl (${rec.season})`,
    source: rec.source,
  };
}
