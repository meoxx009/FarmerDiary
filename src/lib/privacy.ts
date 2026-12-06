import { db } from "@/lib/dexie";
import { clearLocalAuthCookiesAndDemo, setOnboardingCookie } from "@/lib/auth/demo-session";
import { useAppStore } from "@/stores/app-store";

const DATA_CACHE_NAME_PREFIX = "farmerdiary-data";

/**
 * Permanently clears all user-created and cached local data:
 * Dexie IndexedDB tables, Zustand app state, localStorage/sessionStorage keys,
 * and service-worker cached API data.
 */
export async function deleteAllUserData(): Promise<void> {
  await Promise.allSettled([
    db.seasons.clear(),
    db.expenses.clear(),
    db.profitScenarios.clear(),
    db.buyerInterests.clear(),
    db.warehouseEnquiries.clear(),
    db.preferences.clear(),
  ]);

  useAppStore.getState().resetAll();
  clearLocalAuthCookiesAndDemo();
  setOnboardingCookie(false);

  if (typeof window !== "undefined") {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith("farmerdiary-")) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors in restricted contexts.
    }

    try {
      window.sessionStorage.clear();
    } catch {
      // Ignore storage access errors in restricted contexts.
    }

    if ("caches" in window && window.caches) {
      try {
        const cacheNames = await window.caches.keys();
        await Promise.allSettled(
          cacheNames
            .filter((name) => name.toLowerCase().startsWith(DATA_CACHE_NAME_PREFIX))
            .map((name) => window.caches.delete(name))
        );
      } catch {
        // Ignore Cache API errors if unavailable.
      }
    }
  }
}
