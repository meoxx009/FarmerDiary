import type {
  ConfidenceLevel,
  Crop,
  Expense,
  MspRecord,
  PriceSeries,
  Season,
  SeasonType,
  WeatherForecast,
} from "@/lib/types";

export type AreaUnit = "acre" | "hectare";

export type WaterAvailability = "irrigated" | "rainfed" | "mixed";

export type RiskPreference = "low" | "balanced" | "high";

export type InputValueSource = "user" | "diary" | "reference";

export type DataBasisTag =
  | "Our calculation from price history"
  | "Our calculation from weather forecast"
  | "From your inputs"
  | "General guidance (not verified)"
  | "Not enough data"
  | "Verified crop catalogue";

export type RiskBand = "Low" | "Medium" | "High";

export type RiskCategoryId =
  | "price"
  | "weatherClimate"
  | "pestDisease"
  | "inputCost"
  | "marketAccessStorage";

export type MarketSignalMethod =
  | "seasonal history"
  | "trend baseline, limited history"
  | "no_data";

export interface NumericRange {
  low: number;
  high: number;
}

export interface PlannerCropInput {
  cropId: string;
  expectedYieldPerAcre?: number | null;
  costPerAcre?: number | null;
  yieldSource?: InputValueSource;
  costSource?: InputValueSource;
}

export interface PlannerInput {
  planningSeason?: SeasonType;
  today?: string;
  state: string;
  district: string;
  area: number;
  unit: AreaUnit;
  water: WaterAvailability;
  riskPreference: RiskPreference;
  crops: ReadonlyArray<PlannerCropInput>;
}

export interface DiaryCropPrefill {
  cropId: string;
  expectedYieldPerAcre?: number;
  costPerAcre?: number;
  yieldSource?: "diary";
  costSource?: "diary";
  seasonName: string;
  tag: "from your diary";
}

export interface YieldReferenceEntry {
  cropId: string;
  state?: string;
  district?: string;
  yieldPerAcre: number;
  source: string;
}

export interface MomentumSummary {
  currentModal: number | null;
  trailingMedian: number | null;
  pctDiff: number | null;
  direction: "above" | "below" | "near" | "unavailable";
}

export interface MspReferenceSummary {
  available: boolean;
  pricePerQuintal: number | null;
  season: string | null;
  label: string;
  source: string;
  note: "Price support reference";
}

export interface MarketSignalResult {
  range: NumericRange | null;
  method: MarketSignalMethod;
  confidence: ConfidenceLevel;
  reason: string;
  historyDays: number;
  historyLabel: string;
  priorSeasons: number;
  horizonMonths: number;
  horizonCapped: boolean;
  momentum: MomentumSummary;
  msp: MspReferenceSummary;
}

export interface ProfitPotentialReady {
  status: "ready";
  areaAcres: number;
  expectedYieldPerAcre: number;
  costPerAcre: number;
  yieldSource: InputValueSource;
  costSource: InputValueSource;
  perAcreRevenueRange: NumericRange;
  perAcreRange: NumericRange;
  totalRevenueRange: NumericRange;
  totalRange: NumericRange;
  marginRange: NumericRange;
}

export interface ProfitPotentialMissing {
  status: "needs_inputs" | "no_market_data" | "invalid_area";
  areaAcres: number;
  expectedYieldPerAcre: number | null;
  costPerAcre: number | null;
  yieldSource?: InputValueSource;
  costSource?: InputValueSource;
}

export type ProfitPotentialResult =
  | ProfitPotentialReady
  | ProfitPotentialMissing;

export interface RiskCategoryResult {
  id: RiskCategoryId;
  score: number | null;
  band: RiskBand | null;
  configuredWeight: number;
  effectiveWeight: number;
  lowConfidence: boolean;
  reason: string;
  basis: DataBasisTag;
  inputsUsed: ReadonlyArray<string>;
}

export interface RiskAssessmentResult {
  overall: number | null;
  band: RiskBand | null;
  coverage: number;
  coveragePct: number;
  lowDataLabel: "Low data: indicative only" | null;
  categories: ReadonlyArray<RiskCategoryResult>;
}

export interface SeasonTimelineInfo {
  sowing: string;
  harvest: string;
  tag: "General guidance";
}

export interface PlannerCropResult {
  cropId: string;
  cropNameEn: string;
  cropNameHi: string;
  unit: Crop["unit"];
  verified: boolean;
  storable: Crop["storable"];
  perishable: Crop["perishable"];
  waterNeed: Crop["waterNeed"];
  pestPressure: Crop["pestPressure"];
  rainDependence: Crop["rainDependence"];
  market: MarketSignalResult;
  profit: ProfitPotentialResult;
  potentialIndex: number;
  potentialBasis: "relative_profit_per_acre" | "relative_market_signal" | "no_data";
  potentialLabel: "RELATIVE";
  risk: RiskAssessmentResult;
  rankScore: number;
  rank: number;
  notes: ReadonlyArray<string>;
  assumptions: ReadonlyArray<string>;
  timeline: SeasonTimelineInfo;
  priceHistoryPoints?: ReadonlyArray<{ date: string; modal: number | null }>;
  priceSource?: string;
  priceFetchedAt?: string;
  priceDemo?: boolean;
}

export interface PlannerCropDataset {
  crop: Crop | null;
  series: PriceSeries | null;
  msp: MspRecord | null;
  reportingMandisCount30d: number | null;
  diaryPrefill?: DiaryCropPrefill | null;
  yieldReference?: YieldReferenceEntry | null;
}

export interface PlannerDataset {
  byCropId: Readonly<Record<string, PlannerCropDataset>>;
  weatherForecast?: WeatherForecast | null;
}

export interface PlannerRunOptions {
  mode?: "demo" | "live";
  diarySeasons?: ReadonlyArray<Season>;
  diaryExpenses?: ReadonlyArray<Expense>;
  coords?: { lat: number; lon: number };
  weatherForecast?: WeatherForecast | null;
}

export interface PlannerOutput {
  today: string;
  planningSeason: SeasonType;
  planningSeasonLabel: string;
  areaAcres: number;
  water: WaterAvailability;
  riskPreference: RiskPreference;
  rankingFormula: string;
  crops: ReadonlyArray<PlannerCropResult>;
  assumptions: ReadonlyArray<string>;
  demo: boolean;
  fromCache?: boolean;
}
