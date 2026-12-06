"use client";

import * as React from "react";
import {
  getCropById,
  getDistrictCoordinates,
  getForecast,
  getHistory,
  getLatestPrice,
  getLatestPricesForCrop,
  getMandisInDistrict,
  getMandisInState,
  listWarehouses,
} from "@/lib/data";
import { getMspForCrop } from "@/lib/data/msp";
import { db } from "@/lib/dexie";
import {
  evaluateDecision,
  forecastSeries,
  netPerQuintal,
} from "@/lib/engine";
import { fetchOpenMeteoForecast } from "@/lib/open-meteo";
import type {
  ConfidenceLevel,
  Crop,
  Decision,
  DecisionOutcome,
  PriceRecord,
  PriceSeriesPoint,
  WeatherForecast,
} from "@/lib/types";
import { useAppStore } from "@/stores/app-store";

export interface DecisionOptionView {
  outcome: DecisionOutcome;
  rangeLow: number;
  rangeHigh: number;
  confidence: ConfidenceLevel;
  targetMandi?: string;
}

export interface DecisionBreakdownNumbers {
  currentNet: number;
  bestOtherMandiName: string | null;
  bestOtherNet: number | null;
  storageCostPerQtl: number;
  interestCostPerQtl: number;
  annualInterestPct: number;
}

export interface HomeDashboardData {
  crop: Crop;
  mandiNameEn: string;
  mandiNameHi: string;
  latestPrice: PriceRecord;
  sparklinePoints: ReadonlyArray<PriceSeriesPoint>;
  weather: WeatherForecast | null;
  decision: Decision;
  optionViews: Record<DecisionOutcome, DecisionOptionView>;
  breakdown: DecisionBreakdownNumbers;
  seasonSpentTotal: number;
  seasonExpenseCount: number;
  isDemo: boolean;
}

export type HomeDashboardStatus =
  | "loading"
  | "needs_location"
  | "ready"
  | "empty"
  | "error";

export interface UseHomeDashboardResult {
  status: HomeDashboardStatus;
  data: HomeDashboardData | null;
  isCachedOffline: boolean;
  retry: () => void;
}

function ensureRange(low: number, high: number, fallbackPad = 45): { low: number; high: number } {
  const safeLow = Math.max(0, Math.round(Math.min(low, high)));
  const safeHigh = Math.max(0, Math.round(Math.max(low, high)));
  if (safeHigh <= safeLow) {
    return {
      low: Math.max(0, safeLow - fallbackPad),
      high: safeHigh + fallbackPad,
    };
  }
  return { low: safeLow, high: safeHigh };
}

export function useHomeDashboard(): UseHomeDashboardResult {
  const cropId = useAppStore((s) => s.crop);
  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);
  const geoLocation = useAppStore((s) => s.geoLocation);
  const demoMode = useAppStore((s) => s.demoMode);

  const [status, setStatus] = React.useState<HomeDashboardStatus>("loading");
  const [data, setData] = React.useState<HomeDashboardData | null>(null);
  const [isCachedOffline, setIsCachedOffline] = React.useState(false);
  const [retryTick, setRetryTick] = React.useState(0);
  const requestSeqRef = React.useRef(0);

  const retry = React.useCallback(() => {
    setRetryTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const requestSeq = ++requestSeqRef.current;

    const isCurrent = () =>
      active &&
      !controller.signal.aborted &&
      requestSeq === requestSeqRef.current;

    async function load() {
      if (!stateCode || !districtCode) {
        if (isCurrent()) {
          setData(null);
          setIsCachedOffline(false);
          setStatus("needs_location");
        }
        return;
      }

      setStatus("loading");
      setData(null);
      setIsCachedOffline(false);

      const mode = demoMode ? "demo" : "live";
      const crop = getCropById(cropId);
      if (!crop) {
        if (isCurrent()) {
          setData(null);
          setStatus("empty");
        }
        return;
      }

      const districtMandis = getMandisInDistrict(districtCode);
      const stateMandis = getMandisInState(stateCode);
      const primaryMandi = districtMandis[0] ?? stateMandis[0] ?? null;
      const mandiId = primaryMandi?.id ?? districtCode.trim().toLowerCase();
      const cacheKey = `home-snapshot:${crop.id}:${stateCode}:${districtCode}:${mandiId}:${mode}`;

      try {
        const offlineNow =
          typeof navigator !== "undefined" && navigator.onLine === false;

        if (offlineNow) {
          const cached = await db.preferences.get(cacheKey);
          if (cached && isCurrent()) {
            setData(JSON.parse(cached.value) as HomeDashboardData);
            setIsCachedOffline(true);
            setStatus("ready");
            return;
          }
        }

        const coords = geoLocation
          ? { lat: geoLocation.latitude, lon: geoLocation.longitude }
          : getDistrictCoordinates(stateCode, districtCode);

        const fetchOptions = {
          state: stateCode,
          district: districtCode,
          signal: controller.signal,
          throwOnError: true,
        };

        const fetchWeather = async (): Promise<WeatherForecast | null> => {
          try {
            const liveWeather = await fetchOpenMeteoForecast(coords.lat, coords.lon);
            return liveWeather ?? getForecast(coords.lat, coords.lon, mode);
          } catch {
            return getForecast(coords.lat, coords.lon, mode);
          }
        };

        const readExpensesSafe = async () => {
          try {
            return await db.expenses.where("crop").equals(crop.id).toArray();
          } catch {
            return [];
          }
        };

        const [latest, history6m, allCropPrices, weather, warehouses, expenses] =
          await Promise.all([
            getLatestPrice(crop.id, mandiId, mode, fetchOptions),
            getHistory(crop.id, mandiId, 6, mode, {
              ...fetchOptions,
              throwOnError: false,
            }),
            getLatestPricesForCrop(crop.id, mode, {
              ...fetchOptions,
              throwOnError: false,
            }),
            fetchWeather(),
            listWarehouses({ state: stateCode }, mode),
            readExpensesSafe(),
          ]);

        if (!isCurrent()) {
          return;
        }

        if (!latest) {
          setData(null);
          setIsCachedOffline(false);
          setStatus("empty");
          return;
        }

        // Compute current mandi net price & range
        const currentNet = Math.round(
          netPerQuintal({
            price: latest.modal,
            commissionPct: 0.02,
            mandiFeePct: 0.01,
            shrinkagePct: 0.01,
            transportPerQtl: 0,
            loadingPerQtl: 20,
          })
        );
        const currentLow = Math.round(
          netPerQuintal({
            price: latest.min,
            commissionPct: 0.02,
            mandiFeePct: 0.01,
            shrinkagePct: 0.01,
            transportPerQtl: 0,
            loadingPerQtl: 20,
          })
        );
        const currentHigh = Math.round(
          netPerQuintal({
            price: latest.max,
            commissionPct: 0.02,
            mandiFeePct: 0.01,
            shrinkagePct: 0.01,
            transportPerQtl: 0,
            loadingPerQtl: 20,
          })
        );

        // Compute other mandis net prices (assuming indicative ₹80/qtl inter-mandi transport + ₹20 loading)
        const otherMandisWithBounds = allCropPrices
          .filter((r) => r.mandi !== latest.mandi)
          .map((r) => {
            const netModal = Math.round(
              netPerQuintal({
                price: r.modal,
                commissionPct: 0.02,
                mandiFeePct: 0.01,
                shrinkagePct: 0.01,
                transportPerQtl: 80,
                loadingPerQtl: 20,
              })
            );
            const netLow = Math.round(
              netPerQuintal({
                price: r.min,
                commissionPct: 0.02,
                mandiFeePct: 0.01,
                shrinkagePct: 0.01,
                transportPerQtl: 80,
                loadingPerQtl: 20,
              })
            );
            const netHigh = Math.round(
              netPerQuintal({
                price: r.max,
                commissionPct: 0.02,
                mandiFeePct: 0.01,
                shrinkagePct: 0.01,
                transportPerQtl: 80,
                loadingPerQtl: 20,
              })
            );
            return {
              name: r.mandi,
              netPerQuintal: netModal,
              netLow,
              netHigh,
            };
          })
          .sort((a, b) => b.netPerQuintal - a.netPerQuintal);

        const bestOther = otherMandisWithBounds[0] ?? null;

        // Warehouse monthly cost converted from INR/ton/month -> INR/quintal/month (1 ton = 10 qtl)
        const matchingWarehouse =
          warehouses.find((w) => (crop.storable === true ? w.type === "dry" : w.type === "cold")) ??
          warehouses[0];
        const storageCostPerQtl = matchingWarehouse
          ? Math.round(matchingWarehouse.pricePerMonth / 10)
          : crop.storable === true
            ? 15
            : 34;

        const annualInterestRate = 0.07;
        const interestCostPerQtl = Number(
          (currentNet * annualInterestRate * (1 / 12)).toFixed(1)
        );

        const validHistoryPoints = (history6m?.points ?? []).filter(
          (pt) => pt.modal !== null && Number.isFinite(pt.modal)
        );
        const hasEnoughHistory = validHistoryPoints.length >= 14;
        const forecast30 =
          hasEnoughHistory && history6m ? forecastSeries(history6m, 30) : null;
        const day30 = forecast30?.days[forecast30.days.length - 1] ?? null;
        const storageForecastSummary = day30
          ? {
              low: day30.low,
              mid: Math.round((day30.low + day30.high) / 2),
              high: day30.high,
              confidence: forecast30?.confidence ?? ("Low" as const),
              reason: forecast30?.reason ?? "Not enough history yet",
            }
          : null;

        const rawDecision = evaluateDecision({
          crop: {
            id: crop.id,
            storable: crop.storable,
            perishable: crop.perishable,
          },
          quantity: 10,
          currentMandi: {
            name: primaryMandi?.nameEn ?? mandiId,
            netPerQuintal: currentNet,
          },
          otherMandis: otherMandisWithBounds.map((m) => ({
            name: m.name,
            netPerQuintal: m.netPerQuintal,
          })),
          forecastAfterStorage: storageForecastSummary,
          storageCostPerQtl,
          storageMonths: 1,
          annualInterestRate,
        });

        const mspRec = getMspForCrop(crop.id);
        const decision: Decision = hasEnoughHistory
          ? rawDecision
          : {
              ...rawDecision,
              confidence: "Low",
              reason:
                mspRec && mspRec.pricePerQuintal !== null
                  ? `Not enough history yet (<14 days). Comparing latest rate ₹${latest.modal}/qtl vs MSP ₹${mspRec.pricePerQuintal}/qtl.`
                  : `Not enough history yet (<14 days). Comparing latest rate ₹${latest.modal}/qtl (MSP: Abhi data nahi mila).`,
            };

        const sellNowRange = ensureRange(currentLow, currentHigh);
        const sellOtherRange = bestOther
          ? ensureRange(bestOther.netLow, bestOther.netHigh)
          : sellNowRange;
        const storeRange = day30
          ? ensureRange(
              day30.low - storageCostPerQtl - interestCostPerQtl,
              day30.high - storageCostPerQtl - interestCostPerQtl
            )
          : sellNowRange;

        const optionViews: Record<DecisionOutcome, DecisionOptionView> = {
          SELL_NOW: {
            outcome: "SELL_NOW",
            rangeLow: sellNowRange.low,
            rangeHigh: sellNowRange.high,
            confidence: decision.outcome === "SELL_NOW" ? decision.confidence : "Medium",
          },
          STORE: {
            outcome: "STORE",
            rangeLow: storeRange.low,
            rangeHigh: storeRange.high,
            confidence:
              crop.storable === true && crop.perishable !== true && forecast30
                ? decision.outcome === "STORE"
                  ? decision.confidence
                  : forecast30.confidence
                : "Low",
          },
          SELL_AT_OTHER_MANDI: {
            outcome: "SELL_AT_OTHER_MANDI",
            rangeLow: sellOtherRange.low,
            rangeHigh: sellOtherRange.high,
            confidence: bestOther ? "High" : "Low",
            targetMandi: bestOther?.name,
          },
        };

        const validSparkline = validHistoryPoints.slice(-24);

        const seasonSpentTotal = expenses.reduce((sum, e) => sum + e.amount, 0);

        const snapshot: HomeDashboardData = {
          crop,
          mandiNameEn: primaryMandi?.nameEn ?? mandiId,
          mandiNameHi: primaryMandi?.nameHi ?? mandiId,
          latestPrice: latest,
          sparklinePoints: validSparkline,
          weather,
          decision,
          optionViews,
          breakdown: {
            currentNet,
            bestOtherMandiName: bestOther?.name ?? null,
            bestOtherNet: bestOther?.netPerQuintal ?? null,
            storageCostPerQtl,
            interestCostPerQtl,
            annualInterestPct: 7,
          },
          seasonSpentTotal,
          seasonExpenseCount: expenses.length,
          isDemo: latest.demo,
        };

        void db.preferences
          .put({
            key: cacheKey,
            value: JSON.stringify(snapshot),
            updatedAt: new Date().toISOString(),
          })
          .catch(() => undefined);

        if (isCurrent()) {
          setData(snapshot);
          setIsCachedOffline(false);
          setStatus("ready");
        }
      } catch (err) {
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          !isCurrent()
        ) {
          return;
        }
        const offlineNow =
          typeof navigator !== "undefined" && navigator.onLine === false;
        if (offlineNow) {
          try {
            const cached = await db.preferences.get(cacheKey);
            if (cached && isCurrent()) {
              setData(JSON.parse(cached.value) as HomeDashboardData);
              setIsCachedOffline(true);
              setStatus("ready");
              return;
            }
          } catch {
            // ignore dexie read error
          }
        }
        if (isCurrent()) {
          setData(null);
          setStatus("error");
        }
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [cropId, stateCode, districtCode, geoLocation, demoMode, retryTick]);

  return { status, data, isCachedOffline, retry };
}
