import { describe, expect, it } from "vitest";
import {
  getForecast,
  getHistory,
  getLatestPrice,
  getMandisInDistrict,
  getMandisInState,
  getMspDisplay,
  getMspForCrop,
  INDIAN_LOCATIONS,
  listCrops,
  listVerifiedOffers,
  listWarehouses,
  matchStateAndDistrict,
  MSP_UNAVAILABLE_TEXT,
} from "../index";

describe("data adapters", () => {
  it("reads wheat MSP 2425 from msp.json and returns null for other crops", () => {
    const wheatMsp = getMspForCrop("wheat");
    expect(wheatMsp?.pricePerQuintal).toBe(2425);
    expect(wheatMsp?.source).toContain("CACP");

    const soybeanMsp = getMspForCrop("soybean");
    expect(soybeanMsp?.pricePerQuintal).toBeNull();
    expect(getMspDisplay("onion").label).toBe(MSP_UNAVAILABLE_TEXT);
  });

  it("returns empty array for Verified Buyer Offer Board in MVP", async () => {
    const offers = await listVerifiedOffers();
    expect(offers).toEqual([]);
  });

  it("provides deterministic demo prices with demo:true and preserves gaps without interpolation", async () => {
    const first = await getHistory("wheat", "bhopal", 6, "demo");
    const second = await getHistory("wheat", "bhopal", 6, "demo");
    expect(first).toEqual(second);
    expect(first?.demo).toBe(true);

    const hasUninterpolatedGap = first?.points.some((p) => p.modal === null);
    expect(hasUninterpolatedGap).toBe(true);

    const latest = await getLatestPrice("soybean", "sehore", "demo");
    expect(latest?.demo).toBe(true);
    expect(latest?.unit).toBe("INR/quintal");
  });

  it("filters mandis, crops, weather, and warehouses cleanly", async () => {
    expect(listCrops().length).toBeGreaterThanOrEqual(5);
    expect(getMandisInDistrict("bhopal").length).toBeGreaterThanOrEqual(1);
    expect(getMandisInState("mp").length).toBeGreaterThanOrEqual(3);

    const weather = await getForecast(23.25, 77.41, "demo");
    expect(weather?.demo).toBe(true);
    expect(weather?.days).toHaveLength(7);

    const coldWarehouses = await listWarehouses({ type: "cold" }, "demo");
    expect(coldWarehouses.every((w) => w.type === "cold" && w.demo)).toBe(true);

    // Live mode stubs return empty/null cleanly until P17
    expect(await getLatestPrice("wheat", "bhopal", "live")).toBeNull();
    expect(await listWarehouses({}, "live")).toEqual([]);
  });

  it("matches Indian states and districts for reverse geocoding", () => {
    expect(INDIAN_LOCATIONS.length).toBeGreaterThanOrEqual(4);
    expect(matchStateAndDistrict("Madhya Pradesh", "Sehore")).toEqual({
      stateCode: "mp",
      districtCode: "sehore",
    });
    expect(matchStateAndDistrict("Rajasthan", "Udaipur")).toEqual({
      stateCode: "rj",
      districtCode: "udaipur",
    });
  });

  it("ensures every crop in CROPS has an msp.json entry with only wheat = 2425 and gates /api/prices on DATA_GOV_UNITS_CONFIRMED", async () => {
    const allCrops = listCrops();
    const withPrice = allCrops.filter((c) => {
      const m = getMspForCrop(c.id);
      expect(m).not.toBeNull();
      return m?.pricePerQuintal !== null;
    });
    expect(withPrice.map((c) => c.id)).toEqual(["wheat"]);

    const { GET } = await import("@/app/api/prices/route");
    const { NextRequest } = await import("next/server");

    const prevMode = process.env.DATA_MODE;
    const prevConfirmed = process.env.DATA_GOV_UNITS_CONFIRMED;
    try {
      process.env.DATA_MODE = "live";
      process.env.DATA_GOV_UNITS_CONFIRMED = "false";
      const res = await GET(
        new NextRequest("http://localhost:3000/api/prices?type=latest&crop=wheat&mandi=bhopal")
      );
      const json = (await res.json()) as {
        ok: boolean;
        mode: string;
        unitsConfirmed: boolean;
        record?: { demo?: boolean } | null;
      };
      expect(json.ok).toBe(true);
      expect(json.mode).toBe("demo");
      expect(json.unitsConfirmed).toBe(false);
      expect(json.record?.demo).toBe(true);
    } finally {
      process.env.DATA_MODE = prevMode;
      process.env.DATA_GOV_UNITS_CONFIRMED = prevConfirmed;
    }
  });
});
