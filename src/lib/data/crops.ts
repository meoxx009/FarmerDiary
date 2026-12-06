import curatedCropsRaw from "@/data/crops.curated.json";
import type { Crop, DataMode } from "@/lib/types";
import { getDataMode } from "./config";

export const CROPS: ReadonlyArray<Crop> =
  curatedCropsRaw as ReadonlyArray<Crop>;

function normalizeAliasKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

const CROP_ID_BY_LOOKUP = new Map<string, string>();
for (const c of CROPS) {
  CROP_ID_BY_LOOKUP.set(normalizeAliasKey(c.id), c.id);
  CROP_ID_BY_LOOKUP.set(normalizeAliasKey(c.agmarknetName), c.id);
  CROP_ID_BY_LOOKUP.set(normalizeAliasKey(c.nameEn), c.id);
  CROP_ID_BY_LOOKUP.set(normalizeAliasKey(c.nameHi), c.id);
}
for (const c of CROPS) {
  for (const alias of c.aliases) {
    const key = normalizeAliasKey(alias);
    if (key && !CROP_ID_BY_LOOKUP.has(key)) {
      CROP_ID_BY_LOOKUP.set(key, c.id);
    }
  }
}

export function resolveCropId(raw: string): string {
  const key = normalizeAliasKey(raw);
  if (!key) return "wheat";
  return CROP_ID_BY_LOOKUP.get(key) ?? raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
}

function slugifyCommodity(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export interface CropCatalogueOptions {
  mode?: DataMode;
  liveCommodities?: ReadonlyArray<string>;
}

/**
 * Returns the full crop catalogue.
 * In live mode (or when distinct live Agmarknet commodity strings are provided),
 * curated crops are merged with uncurated dataset commodities under category "other".
 */
export function getCropCatalogue(
  options: CropCatalogueOptions = {}
): ReadonlyArray<Crop> {
  const mode = getDataMode(options.mode);
  const liveList = options.liveCommodities ?? [];
  if (mode !== "live" && liveList.length === 0) {
    return CROPS;
  }

  const byId = new Map<string, Crop>(CROPS.map((c) => [c.id, c]));
  const seenAgmarknet = new Set(
    CROPS.map((c) => normalizeAliasKey(c.agmarknetName))
  );

  for (const rawCommodity of liveList) {
    const trimmed = rawCommodity.trim();
    if (!trimmed) continue;
    const norm = normalizeAliasKey(trimmed);
    if (seenAgmarknet.has(norm) || CROP_ID_BY_LOOKUP.has(norm)) continue;

    const id = slugifyCommodity(trimmed);
    if (!id || byId.has(id)) continue;

    seenAgmarknet.add(norm);
    byId.set(id, {
      id,
      agmarknetName: trimmed,
      nameEn: trimmed,
      nameHi: trimmed,
      aliases: [norm],
      category: "other",
      seasons: [],
      storable: null,
      perishable: null,
      waterNeed: null,
      unit: null,
      verified: false,
      source: "Agmarknet live commodity list (attributes not verified)",
    });
  }

  return Array.from(byId.values());
}

export function listCrops(options?: CropCatalogueOptions): ReadonlyArray<Crop> {
  return getCropCatalogue(options);
}

export function getCropById(
  cropId: string,
  options?: CropCatalogueOptions
): Crop | null {
  const key = normalizeAliasKey(cropId);
  if (!key) return null;
  const catalogue = getCropCatalogue(options);
  const resolved = CROP_ID_BY_LOOKUP.get(key) ?? key;
  return (
    catalogue.find(
      (c) =>
        c.id === resolved ||
        normalizeAliasKey(c.agmarknetName) === key ||
        normalizeAliasKey(c.id) === key
    ) ?? null
  );
}

export function isQuintalCrop(
  crop: Pick<Crop, "unit"> | null | undefined
): boolean {
  return crop?.unit === "quintal";
}
