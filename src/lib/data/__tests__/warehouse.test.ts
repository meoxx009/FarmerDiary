import { describe, expect, it } from "vitest";
import type { Warehouse } from "../../types";
import {
  MAX_ENQUIRY_MESSAGE_CHARS,
  filterAndSortWarehouses,
  normalizeIndianMobile,
  storageCostPerQuintal,
  validateEnquiryMessage,
} from "../warehouseEnquiry";

const SAMPLE_WAREHOUSES: ReadonlyArray<Warehouse> = [
  {
    id: "w1",
    name: "Alpha Godown",
    district: "bhopal",
    state: "mp",
    type: "dry",
    capacity: 2500,
    pricePerTon: 140,
    pricePerMonth: 140,
    pricePerYear: 1500,
    wdraRegistered: true,
    source: "WDRA",
    fetchedAt: "2026-12-05T08:00:00Z",
    demo: true,
  },
  {
    id: "w2",
    name: "Beta Cold Storage",
    district: "sehore",
    state: "mp",
    type: "cold",
    capacity: 1800,
    pricePerTon: 320,
    pricePerMonth: 320,
    pricePerYear: 3500,
    wdraRegistered: false,
    source: "State List",
    fetchedAt: "2026-12-05T08:00:00Z",
    demo: true,
  },
  {
    id: "w3",
    name: "Gamma Grain Hub",
    district: "indore",
    state: "mp",
    type: "dry",
    capacity: 4200,
    pricePerTon: 155,
    pricePerMonth: 155,
    pricePerYear: 1680,
    wdraRegistered: true,
    source: "WDRA",
    fetchedAt: "2026-12-05T08:00:00Z",
    demo: true,
  },
];

describe("data/warehouseEnquiry", () => {
  it("converts price per ton to per-quintal helper cleanly", () => {
    expect(storageCostPerQuintal(140)).toBe(14);
    expect(storageCostPerQuintal(155)).toBe(15.5);
    expect(storageCostPerQuintal(-10)).toBe(0);
  });

  it("validates 10-digit Indian mobile numbers", () => {
    expect(normalizeIndianMobile("9876543210")).toBe("9876543210");
    expect(normalizeIndianMobile("+91 98765 43210")).toBe("9876543210");
    expect(normalizeIndianMobile("09876543210")).toBe("9876543210");
    expect(normalizeIndianMobile("1234567890")).toBeNull();
    expect(normalizeIndianMobile("98765")).toBeNull();
  });

  it("filters by district, price, capacity, WDRA and sorts deterministically", () => {
    const byCap = filterAndSortWarehouses(SAMPLE_WAREHOUSES, {
      district: "all",
      maxPricePerTon: 200,
      minCapacity: 2000,
      wdraOnly: true,
      sortBy: "capacity_desc",
    });
    expect(byCap.map((w) => w.id)).toEqual(["w3", "w1"]);

    const byDistrict = filterAndSortWarehouses(SAMPLE_WAREHOUSES, {
      district: "sehore",
      maxPricePerTon: 400,
      minCapacity: 0,
      wdraOnly: false,
      sortBy: "price_asc",
    });
    expect(byDistrict.map((w) => w.id)).toEqual(["w2"]);
  });

  it("enforces 500-char limit on enquiry messages", () => {
    expect(validateEnquiryMessage("Please confirm dry space.")).toBe(true);
    expect(validateEnquiryMessage("x".repeat(MAX_ENQUIRY_MESSAGE_CHARS))).toBe(true);
    expect(validateEnquiryMessage("x".repeat(MAX_ENQUIRY_MESSAGE_CHARS + 1))).toBe(false);
  });
});
