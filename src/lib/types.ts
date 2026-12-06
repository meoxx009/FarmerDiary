export type ConfidenceLevel = "High" | "Medium" | "Low";

export type DataMode = "demo" | "live";

export type CropCategory =
  | "cereal"
  | "pulse"
  | "oilseed"
  | "vegetable"
  | "fruit"
  | "spice"
  | "fibre"
  | "flower"
  | "plantation"
  | "other";

export type CropWaterNeed = "low" | "medium" | "high";

export type CropUnit = "quintal" | "other";

export interface Crop {
  id: string;
  agmarknetName: string;
  nameEn: string;
  nameHi: string;
  aliases: ReadonlyArray<string>;
  category: CropCategory;
  seasons: ReadonlyArray<SeasonType>;
  storable: boolean | null;
  perishable: boolean | null;
  waterNeed: CropWaterNeed | null;
  pestPressure?: "low" | "medium" | "high" | null;
  rainDependence?: "low" | "medium" | "high" | null;
  unit: CropUnit | null;
  verified: boolean;
  source: string;
  defaultVariety?: string;
}

export interface Mandi {
  id: string;
  nameEn: string;
  nameHi: string;
  district: string;
  state: string;
  demo: boolean;
}

export interface PriceRecord {
  mandi: string;
  crop: string;
  variety: string;
  date: string;
  min: number;
  max: number;
  modal: number;
  unit: "INR/quintal";
  source: string;
  fetchedAt: string;
  demo: boolean;
  cached?: boolean;
}

export interface PriceSeriesPoint {
  date: string;
  min: number | null;
  max: number | null;
  modal: number | null;
}

export interface PriceSeries {
  crop: string;
  mandi: string;
  variety: string;
  unit: "INR/quintal";
  points: ReadonlyArray<PriceSeriesPoint>;
  availableDays?: number;
  source: string;
  fetchedAt: string;
  demo: boolean;
  cached?: boolean;
}

export interface WeatherDay {
  date: string;
  tempMinC: number;
  tempMaxC: number;
  rainMm: number;
  rainProbPct: number;
  humidityPct: number;
  windKmh: number;
  condition: "clear" | "partly_cloudy" | "rain" | "heat" | "wind";
  riskFlag?: "rain" | "heat" | "wind";
}

export interface WeatherHourlyRain {
  hourLabel: string;
  rainProbPct: number;
  rainMm: number;
}

export interface WeatherForecast {
  lat: number;
  lon: number;
  days: ReadonlyArray<WeatherDay>;
  hourlyRain?: ReadonlyArray<WeatherHourlyRain>;
  source: string;
  fetchedAt: string;
  demo: boolean;
}

export interface Warehouse {
  id: string;
  name: string;
  district: string;
  state: string;
  type: "cold" | "dry";
  capacity: number;
  pricePerTon: number;
  pricePerMonth: number;
  pricePerYear: number;
  wdraRegistered?: boolean;
  contactPhone?: string;
  source: string;
  fetchedAt: string;
  demo: boolean;
}

export interface BuyerOffer {
  id: string;
  buyerName: string;
  crop: string;
  district: string;
  pricePerQuintal: number;
  unit: "INR/quintal";
  verifiedAt: string;
  source: string;
}

export type DiaryCategory =
  | "cultivation"
  | "sowing"
  | "harvesting"
  | "fertilizer"
  | "other";

export type ExpenseCategory =
  | DiaryCategory
  | "seed"
  | "pesticide"
  | "labour"
  | "irrigation"
  | "transport";

export type SeasonType = "kharif" | "rabi" | "zaid";

export type SeasonStatus = "planned" | "active" | "completed";

export interface Expense {
  id: string;
  seasonId: string;
  crop: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  note?: string;
}

export interface Season {
  id: string;
  name: string;
  crop: string;
  seasonType: SeasonType;
  year: string;
  areaAcres?: number;
  expectedYieldQtl?: number;
  totalSeasonCost: number;
  status?: SeasonStatus;
  createdAt?: string;
}

export type DecisionOutcome = "SELL_NOW" | "SELL_AT_OTHER_MANDI" | "STORE";

export interface Decision {
  outcome: DecisionOutcome;
  targetMandi?: string;
  expectedRange: {
    low: number;
    high: number;
  };
  confidence: ConfidenceLevel;
  reason: string;
  assumptions: ReadonlyArray<string>;
}

export interface ForecastDay {
  date: string;
  low: number;
  high: number;
}

export interface Forecast {
  days: ReadonlyArray<ForecastDay>;
  confidence: ConfidenceLevel;
  reason: string;
  method: "moving_avg_trend_seasonal";
  pastAccuracyMape: number | null;
  demo: boolean;
}

export interface MspRecord {
  crop: string;
  season: string;
  pricePerQuintal: number | null;
  source: string;
  note: string;
}

export interface WarehouseEnquiryInput {
  warehouseId: string;
  warehouseName: string;
  name: string;
  phone: string;
  crop: string;
  quantityQtl: number;
  durationMonths: number;
  message?: string;
  consentGiven: boolean;
}

export interface WarehouseEnquiryRecord extends WarehouseEnquiryInput {
  id: string;
  createdAt: string;
  demo: boolean;
}
