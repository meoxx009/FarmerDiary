import { getToday } from "@/lib/season";
import type { DataMode, Warehouse } from "@/lib/types";
import { getDataMode } from "./config";

const DEMO_FETCHED_AT = "dynamic";

export const DEMO_WAREHOUSES: ReadonlyArray<Warehouse> = [
  {
    id: "wh-bhopal-1",
    name: "Narmada Krishi Godown",
    district: "bhopal",
    state: "mp",
    type: "dry",
    capacity: 2500,
    pricePerTon: 140,
    pricePerMonth: 140,
    pricePerYear: 1500,
    wdraRegistered: true,
    contactPhone: "+91-755-2400101 (Demo)",
    source: "WDRA Directory (Demo dataset)",
    fetchedAt: DEMO_FETCHED_AT,
    demo: true,
  },
  {
    id: "wh-sehore-1",
    name: "Malwa Cold Storage & Agro",
    district: "sehore",
    state: "mp",
    type: "cold",
    capacity: 1800,
    pricePerTon: 320,
    pricePerMonth: 320,
    pricePerYear: 3500,
    wdraRegistered: false,
    contactPhone: "+91-7562-220144 (Demo)",
    source: "State Cold Storage List (Demo dataset)",
    fetchedAt: DEMO_FETCHED_AT,
    demo: true,
  },
  {
    id: "wh-indore-1",
    name: "Devi Ahilya Grain Warehouse",
    district: "indore",
    state: "mp",
    type: "dry",
    capacity: 4200,
    pricePerTon: 155,
    pricePerMonth: 155,
    pricePerYear: 1680,
    wdraRegistered: true,
    contactPhone: "+91-731-2510890 (Demo)",
    source: "WDRA Directory (Demo dataset)",
    fetchedAt: DEMO_FETCHED_AT,
    demo: true,
  },
  {
    id: "wh-vidisha-1",
    name: "Betwa Kisan Bhandar",
    district: "vidisha",
    state: "mp",
    type: "dry",
    capacity: 3000,
    pricePerTon: 130,
    pricePerMonth: 130,
    pricePerYear: 1400,
    wdraRegistered: true,
    contactPhone: "+91-7592-230411 (Demo)",
    source: "WDRA Directory (Demo dataset)",
    fetchedAt: DEMO_FETCHED_AT,
    demo: true,
  },
  {
    id: "wh-jaipur-1",
    name: "Shekhawati Cold Chamber",
    district: "jaipur",
    state: "rj",
    type: "cold",
    capacity: 2200,
    pricePerTon: 340,
    pricePerMonth: 340,
    pricePerYear: 3700,
    wdraRegistered: false,
    contactPhone: "+91-141-2330912 (Demo)",
    source: "State Cold Storage List (Demo dataset)",
    fetchedAt: DEMO_FETCHED_AT,
    demo: true,
  },
];

export interface WarehouseFilters {
  district?: string;
  state?: string;
  type?: "cold" | "dry";
  wdraOnly?: boolean;
}

export async function listWarehouses(
  filters: WarehouseFilters = {},
  modeOverride?: DataMode
): Promise<ReadonlyArray<Warehouse>> {
  if (getDataMode(modeOverride) === "live") {
    if (
      typeof window !== "undefined" &&
      window.location?.origin?.startsWith("http")
    ) {
      try {
        const params = new URLSearchParams();
        if (filters.state) params.set("state", filters.state);
        if (filters.district) params.set("district", filters.district);
        if (filters.type) params.set("type", filters.type);
        if (filters.wdraOnly) params.set("wdraOnly", "true");
        const res = await fetch(`/api/warehouses?${params.toString()}`);
        if (res.ok) {
          const data: unknown = await res.json();
          if (
            typeof data === "object" &&
            data !== null &&
            "items" in data &&
            Array.isArray((data as { items: unknown[] }).items)
          ) {
            return (data as { items: ReadonlyArray<Warehouse> }).items;
          }
        }
      } catch {
        return [];
      }
    }
    return [];
  }

  const fetchedAt = `${getToday({ search: "" })}T08:30:00+05:30`;
  return DEMO_WAREHOUSES.filter((w) => {
    if (filters.state && w.state.toLowerCase() !== filters.state.toLowerCase()) {
      return false;
    }
    if (filters.district && w.district.toLowerCase() !== filters.district.toLowerCase()) {
      return false;
    }
    if (filters.type && w.type !== filters.type) {
      return false;
    }
    if (filters.wdraOnly && !w.wdraRegistered) {
      return false;
    }
    return true;
  }).map((w) => ({ ...w, fetchedAt }));
}
