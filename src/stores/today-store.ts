"use client";

import { create } from "zustand";
import {
  daysUntilNextSeason,
  getNextSeason,
  getNextSeasonStartDate,
  getSeasonFor,
  getToday,
  type SeasonConfig,
} from "@/lib/season";

export interface TodaySnapshot {
  today: string;
  season: SeasonConfig;
  nextSeason: SeasonConfig;
  nextSeasonStartDate: string;
  daysUntilNext: number;
}

export function buildTodaySnapshot(isoDate: string): TodaySnapshot {
  return {
    today: isoDate,
    season: getSeasonFor(isoDate),
    nextSeason: getNextSeason(isoDate),
    nextSeasonStartDate: getNextSeasonStartDate(isoDate),
    daysUntilNext: daysUntilNextSeason(isoDate),
  };
}

export interface TodayStoreState extends TodaySnapshot {
  refreshToday: () => void;
}

// Keep SSR and first client render aligned on the real IST date;
// ?today= override in dev applies safely post-hydration inside TodaySync.
const INITIAL_IST_TODAY = getToday({ search: "" });

export const useTodayStore = create<TodayStoreState>()((set, get) => ({
  ...buildTodaySnapshot(INITIAL_IST_TODAY),
  refreshToday: () => {
    const nextToday = getToday();
    if (nextToday !== get().today) {
      set(buildTodaySnapshot(nextToday));
    }
  },
}));
