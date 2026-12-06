import Dexie, { type EntityTable } from "dexie";
import type { Expense, Season, WarehouseEnquiryRecord } from "./types";

export interface LocalPreference {
  key: string;
  value: string;
  updatedAt: string;
}

export type BuyerType = "fpo" | "mill" | "trader" | "corporate";

export interface BuyerInterestRecord {
  id: string;
  name: string;
  type: BuyerType;
  crop: string;
  phone: string;
  createdAt: string;
}

export interface ProfitScenarioRecord {
  id: string;
  crop: string;
  quantity: number;
  mandiA: string;
  mandiB: string;
  netPerQtlA: number;
  netPerQtlB: number;
  totalProfitA: number;
  totalProfitB: number;
  mode?: "single" | "compare";
  cityA?: string;
  cityB?: string | null;
  profitMarginPctA?: number;
  profitMarginPctB?: number | null;
  createdAt: string;
}

class FarmerDiaryDatabase extends Dexie {
  preferences!: EntityTable<LocalPreference, "key">;
  expenses!: EntityTable<Expense, "id">;
  seasons!: EntityTable<Season, "id">;
  buyerInterests!: EntityTable<BuyerInterestRecord, "id">;
  profitScenarios!: EntityTable<ProfitScenarioRecord, "id">;
  warehouseEnquiries!: EntityTable<WarehouseEnquiryRecord, "id">;

  constructor() {
    super("farmerdiary-db");
    this.version(1).stores({
      preferences: "key, updatedAt",
    });
    this.version(2).stores({
      preferences: "key, updatedAt",
      expenses: "id, seasonId, crop, category, date",
    });
    this.version(3).stores({
      preferences: "key, updatedAt",
      expenses: "id, seasonId, crop, category, date",
      buyerInterests: "id, crop, type, createdAt",
    });
    this.version(4).stores({
      preferences: "key, updatedAt",
      expenses: "id, seasonId, crop, category, date",
      buyerInterests: "id, crop, type, createdAt",
      profitScenarios: "id, crop, createdAt",
    });
    this.version(5).stores({
      preferences: "key, updatedAt",
      expenses: "id, seasonId, crop, category, date",
      seasons: "id, crop, seasonType, createdAt",
      buyerInterests: "id, crop, type, createdAt",
      profitScenarios: "id, crop, createdAt",
    });
    this.version(6).stores({
      preferences: "key, updatedAt",
      expenses: "id, seasonId, crop, category, date",
      seasons: "id, crop, seasonType, createdAt",
      buyerInterests: "id, crop, type, createdAt",
      profitScenarios: "id, crop, createdAt",
      warehouseEnquiries: "id, warehouseId, crop, createdAt",
    });
    this.version(7)
      .stores({
        preferences: "key, updatedAt",
        expenses: "id, seasonId, crop, category, date",
        seasons: "id, crop, seasonType, status, createdAt",
        buyerInterests: "id, crop, type, createdAt",
        profitScenarios: "id, crop, createdAt",
        warehouseEnquiries: "id, warehouseId, crop, createdAt",
      })
      .upgrade((tx) =>
        tx
          .table("seasons")
          .toCollection()
          .modify((season: Partial<Season>) => {
            if (!season.status) {
              season.status = "active";
            }
          })
      );
  }
}

export const db = new FarmerDiaryDatabase();
