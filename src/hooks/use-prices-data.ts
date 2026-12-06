"use client";

import * as React from "react";
import {
  approxStraightLineKm,
  getCropById,
  getDistrictCoordinates,
  getHistory,
  getLatestPrice,
  getLatestPricesForCrop,
  getMandisInDistrict,
  getMandisInState,
  getMspForCrop,
  listAllMandis,
  listVerifiedOffers,
} from "@/lib/data";
import { db, type BuyerInterestRecord } from "@/lib/dexie";
import type {
  BuyerOffer,
  Crop,
  Mandi,
  MspRecord,
  PriceRecord,
  PriceSeries,
} from "@/lib/types";
import { useAppStore } from "@/stores/app-store";

export interface NearbyMandiItem {
  mandi: Mandi;
  record: PriceRecord;
  approxKm: number;
}

export interface PricesDataPayload {
  crop: Crop;
  activeMandi: Mandi;
  availableMandis: ReadonlyArray<Mandi>;
  latestPrice: PriceRecord;
  history6m: PriceSeries;
  nearbyMandis: ReadonlyArray<NearbyMandiItem>;
  msp: MspRecord | null;
  verifiedOffers: ReadonlyArray<BuyerOffer>;
  localInterests: ReadonlyArray<BuyerInterestRecord>;
}

export type PricesStatus = "loading" | "ready" | "empty" | "error";

export function usePricesData(selectedMandiId: string) {
  const cropId = useAppStore((s) => s.crop);
  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);
  const demoMode = useAppStore((s) => s.demoMode);

  const [status, setStatus] = React.useState<PricesStatus>("loading");
  const [data, setData] = React.useState<PricesDataPayload | null>(null);
  const [isCachedOffline, setIsCachedOffline] = React.useState(false);
  const [retryTick, setRetryTick] = React.useState(0);

  const retry = React.useCallback(() => {
    setRetryTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let active = true;

    async function load() {
      setStatus("loading");
      const mode = demoMode ? "demo" : "live";
      const crop = getCropById(cropId) ?? getCropById("wheat");
      if (!crop) {
        if (active) {
          setData(null);
          setStatus("empty");
        }
        return;
      }

      const distMandis = districtCode ? getMandisInDistrict(districtCode) : [];
      const stateMandis = stateCode ? getMandisInState(stateCode) : [];
      const allMandis = listAllMandis();

      // Order mandis: district first, then same state, then remaining mandis
      const seen = new Set<string>();
      const availableMandis: Mandi[] = [];
      for (const m of [...distMandis, ...stateMandis, ...allMandis]) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          availableMandis.push(m);
        }
      }

      const activeMandi =
        availableMandis.find((m) => m.id === selectedMandiId) ??
        availableMandis[0];

      if (!activeMandi) {
        if (active) {
          setData(null);
          setStatus("empty");
        }
        return;
      }

      const cacheKey = `prices-snapshot:${crop.id}:${activeMandi.id}:${mode}`;

      try {
        const offlineNow =
          typeof navigator !== "undefined" && navigator.onLine === false;

        if (offlineNow) {
          const cached = await db.preferences.get(cacheKey);
          if (cached && active) {
            setData(JSON.parse(cached.value) as PricesDataPayload);
            setIsCachedOffline(true);
            setStatus("ready");
            return;
          }
        }

        const [latestPrice, history6m, allPrices, verifiedOffers, localInterests] =
          await Promise.all([
            getLatestPrice(crop.id, activeMandi.id, mode),
            getHistory(crop.id, activeMandi.id, 6, mode),
            getLatestPricesForCrop(crop.id, mode),
            listVerifiedOffers(),
            db.buyerInterests.toArray().catch(() => []),
          ]);

        if (!latestPrice) {
          if (active) {
            setData(null);
            setIsCachedOffline(false);
            setStatus("empty");
          }
          return;
        }

        const effectiveHistory6m = history6m ?? {
          crop: latestPrice.crop,
          mandi: latestPrice.mandi,
          variety: latestPrice.variety,
          unit: latestPrice.unit,
          points: [],
          availableDays: 0,
          source: latestPrice.source,
          fetchedAt: latestPrice.fetchedAt,
          demo: latestPrice.demo,
        };

        const userCoords = getDistrictCoordinates(
          stateCode || activeMandi.state,
          districtCode || activeMandi.district
        );

        const nearbyMandis: NearbyMandiItem[] = availableMandis
          .map((m) => {
            const rec = allPrices.find((r) => r.mandi === m.id);
            if (!rec) return null;
            const mCoords = getDistrictCoordinates(m.state, m.district);
            return {
              mandi: m,
              record: rec,
              approxKm: approxStraightLineKm(userCoords, mCoords),
            };
          })
          .filter((item): item is NearbyMandiItem => item !== null);

        const msp = getMspForCrop(crop.id);

        const payload: PricesDataPayload = {
          crop,
          activeMandi,
          availableMandis,
          latestPrice,
          history6m: effectiveHistory6m,
          nearbyMandis,
          msp,
          verifiedOffers,
          localInterests,
        };

        await db.preferences
          .put({
            key: cacheKey,
            value: JSON.stringify(payload),
            updatedAt: new Date().toISOString(),
          })
          .catch(() => undefined);

        if (active) {
          setData(payload);
          setIsCachedOffline(false);
          setStatus("ready");
        }
      } catch {
        try {
          const cached = await db.preferences.get(cacheKey);
          if (cached && active) {
            setData(JSON.parse(cached.value) as PricesDataPayload);
            setIsCachedOffline(true);
            setStatus("ready");
            return;
          }
        } catch {
          // ignore dexie read error
        }
        if (active) {
          setStatus("error");
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [cropId, stateCode, districtCode, demoMode, selectedMandiId, retryTick]);

  return { status, data, isCachedOffline, retry };
}
