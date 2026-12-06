"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { getMsUntilNextIstMidnight } from "@/lib/season";
import { useTodayStore, type TodaySnapshot } from "@/stores/today-store";

export interface UseTodayResult extends TodaySnapshot {
  refreshToday: () => void;
}

export function useToday(): UseTodayResult {
  const today = useTodayStore((s) => s.today);
  const season = useTodayStore((s) => s.season);
  const nextSeason = useTodayStore((s) => s.nextSeason);
  const nextSeasonStartDate = useTodayStore((s) => s.nextSeasonStartDate);
  const daysUntilNext = useTodayStore((s) => s.daysUntilNext);
  const refreshToday = useTodayStore((s) => s.refreshToday);

  return {
    today,
    season,
    nextSeason,
    nextSeasonStartDate,
    daysUntilNext,
    refreshToday,
  };
}

/**
 * Mounted once in AppShell to apply ?today= overrides after hydration,
 * recompute at IST midnight, and refresh on window focus / tab visibility.
 */
export function TodaySync() {
  const pathname = usePathname();
  const refreshToday = useTodayStore((s) => s.refreshToday);

  React.useEffect(() => {
    refreshToday();

    let midnightTimer: number | null = null;
    const scheduleMidnightRefresh = () => {
      const delayMs = getMsUntilNextIstMidnight();
      midnightTimer = window.setTimeout(() => {
        refreshToday();
        scheduleMidnightRefresh();
      }, delayMs);
    };
    scheduleMidnightRefresh();

    const handleFocus = () => {
      refreshToday();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        refreshToday();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (midnightTimer !== null) {
        window.clearTimeout(midnightTimer);
      }
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshToday, pathname]);

  return null;
}
