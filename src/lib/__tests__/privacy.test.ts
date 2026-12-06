import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/dexie";
import { deleteAllUserData } from "@/lib/privacy";
import { useAppStore } from "@/stores/app-store";

describe("deleteAllUserData", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAppStore.setState({
      language: "en",
      state: "mp",
      district: "bhopal",
      crop: "soybean",
      consentFlags: { location: true, photo: true },
      onboardingCompleted: true,
      liteVisuals: true,
      liteVisualsAutoDetected: true,
    });
  });

  it("clears Dexie tables, resets Zustand store, removes localStorage keys, and clears data caches", async () => {
    const clearSeasons = vi.spyOn(db.seasons, "clear").mockResolvedValue();
    const clearExpenses = vi.spyOn(db.expenses, "clear").mockResolvedValue();
    const clearProfit = vi.spyOn(db.profitScenarios, "clear").mockResolvedValue();
    const clearBuyer = vi.spyOn(db.buyerInterests, "clear").mockResolvedValue();
    const clearEnq = vi.spyOn(db.warehouseEnquiries, "clear").mockResolvedValue();
    const clearPref = vi.spyOn(db.preferences, "clear").mockResolvedValue();

    const removeItem = vi.fn();
    const sessionClear = vi.fn();
    const deleteCache = vi.fn().mockResolvedValue(true);

    vi.stubGlobal("window", {
      localStorage: {
        length: 2,
        key: (idx: number) => (idx === 0 ? "farmerdiary-app-store" : "other-key"),
        removeItem,
      },
      sessionStorage: {
        clear: sessionClear,
      },
      caches: {
        keys: vi.fn().mockResolvedValue(["farmerdiary-shell-v2", "farmerdiary-data-v1"]),
        delete: deleteCache,
      },
    });

    await deleteAllUserData();

    expect(clearSeasons).toHaveBeenCalledOnce();
    expect(clearExpenses).toHaveBeenCalledOnce();
    expect(clearProfit).toHaveBeenCalledOnce();
    expect(clearBuyer).toHaveBeenCalledOnce();
    expect(clearEnq).toHaveBeenCalledOnce();
    expect(clearPref).toHaveBeenCalledOnce();

    const state = useAppStore.getState();
    expect(state.state).toBe("");
    expect(state.district).toBe("");
    expect(state.crop).toBe("wheat");
    expect(state.consentFlags).toEqual({ location: false, photo: false });
    expect(state.onboardingCompleted).toBe(false);
    expect(state.liteVisuals).toBe(false);
    expect(state.language).toBe("hi");

    expect(removeItem).toHaveBeenCalledWith("farmerdiary-app-store");
    expect(removeItem).not.toHaveBeenCalledWith("other-key");
    expect(sessionClear).toHaveBeenCalledOnce();
    expect(deleteCache).toHaveBeenCalledWith("farmerdiary-data-v1");
    expect(deleteCache).not.toHaveBeenCalledWith("farmerdiary-shell-v2");
  });
});
