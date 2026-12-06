import { describe, expect, it } from "vitest";
import {
  getCropById,
  getCropCatalogue,
  getDistricts,
  getLatestPrice,
  getMandis,
  getStates,
  isQuintalCrop,
  resolveCropId,
} from "../index";
import { searchAndRankItems } from "@/lib/search/combobox-search";
import { getCropsInSeason } from "@/lib/season";

describe("crop catalogue & searchable ranking", () => {
  const catalogue = getCropCatalogue();
  const searchableCrops = catalogue.map((c) => ({
    value: c.id,
    label: c.nameEn,
    secondaryLabel: c.nameHi,
    aliases: [c.id, c.agmarknetName, ...c.aliases],
  }));

  it("includes curated crops across all 10 categories with verified:false draft source", () => {
    const categories = new Set(catalogue.map((c) => c.category));
    expect(categories).toEqual(
      new Set([
        "cereal",
        "pulse",
        "oilseed",
        "vegetable",
        "fruit",
        "spice",
        "fibre",
        "flower",
        "plantation",
        "other",
      ])
    );
    expect(catalogue.every((c) => c.verified === false)).toBe(true);
    expect(catalogue.every((c) => c.source.includes("Agmarknet"))).toBe(true);
  });

  it("finds Wheat for gehu/gehun/wheat/गेहूं, Potato for aloo/आलू, Paddy for dhan, Tomato for typo tomatto, and empty on miss", () => {
    for (const q of ["gehu", "gehun", "wheat", "गेहूं"]) {
      const hits = searchAndRankItems(searchableCrops, q);
      expect(hits[0]?.value, `query=${q}`).toBe("wheat");
    }

    for (const q of ["aloo", "आलू"]) {
      const hits = searchAndRankItems(searchableCrops, q);
      expect(hits[0]?.value, `query=${q}`).toBe("potato");
    }

    expect(searchAndRankItems(searchableCrops, "dhan")[0]?.value).toBe("paddy");
    expect(searchAndRankItems(searchableCrops, "tomatto")[0]?.value).toBe("tomato");
    expect(searchAndRankItems(searchableCrops, "zzzz_nonexistent_crop")).toEqual([]);
  });

  it("identifies quintal vs non-quintal crops and unknown unit crops", () => {
    expect(isQuintalCrop(getCropById("wheat"))).toBe(true);
    expect(isQuintalCrop(getCropById("coconut"))).toBe(false); // unit: "other"
    expect(isQuintalCrop(getCropById("jasmine"))).toBe(false); // unit: null
  });

  it("merges uncurated live commodities under category other and migrates legacy crop IDs", () => {
    expect(resolveCropId("Wheat")).toBe("wheat");
    expect(resolveCropId("gehu")).toBe("wheat");

    const merged = getCropCatalogue({
      mode: "live",
      liveCommodities: ["Wheat", "Dragon Fruit Test"],
    });
    const extra = merged.find((c) => c.nameEn === "Dragon Fruit Test");
    expect(extra).toBeDefined();
    expect(extra?.category).toBe("other");
    expect(extra?.storable).toBeNull();
    expect(extra?.unit).toBeNull();
    expect(extra?.verified).toBe(false);
  });

  it("provides seasonal crop IDs, location pickers, and synthetic demo prices for any crop", async () => {
    expect(getCropsInSeason("rabi")).toContain("wheat");
    expect(getCropsInSeason("kharif")).toContain("paddy");
    expect(getStates().length).toBeGreaterThanOrEqual(4);
    expect(getDistricts("mp").length).toBeGreaterThanOrEqual(4);
    expect(getMandis("mp", "bhopal").length).toBeGreaterThanOrEqual(1);

    const spicePrice = await getLatestPrice("cumin", "jaipur", "demo");
    expect(spicePrice?.demo).toBe(true);
    expect(spicePrice?.source).toContain("synthetic");
  });

  it("handles 1,200+ searchable items swiftly without jank", () => {
    const bulk = Array.from({ length: 1200 }, (_, i) => ({
      value: `item-${i}`,
      label: i === 777 ? "Special Mango Alphanso" : `Commodity Sample ${i}`,
      aliases: [`alias_${i}`],
    }));
    const start = performance.now();
    const hits = searchAndRankItems(bulk, "alphanso");
    const elapsedMs = performance.now() - start;
    expect(hits[0]?.value).toBe("item-777");
    expect(elapsedMs).toBeLessThan(250);
  });
});
