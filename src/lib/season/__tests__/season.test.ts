import { describe, expect, it } from "vitest";
import {
  daysUntilNextSeason,
  formatDateForLocale,
  getCropsInSeason,
  getNextSeason,
  getSeasonFor,
  getSeasonLabel,
  getToday,
} from "../index";

describe("src/lib/season", () => {
  it("resolves seasons and labels across wrap-around year boundaries", () => {
    expect(getSeasonLabel(getSeasonFor("2025-12-12"), "2025-12-12")).toBe(
      "Rabi 2025-26"
    );
    expect(getSeasonLabel(getSeasonFor("2026-02-10"), "2026-02-10")).toBe(
      "Rabi 2025-26"
    );
    expect(getSeasonFor("2026-03-31").id).toBe("rabi");
    expect(getSeasonLabel(getSeasonFor("2026-03-31"), "2026-03-31")).toBe(
      "Rabi 2025-26"
    );

    expect(getSeasonFor("2026-04-01").id).toBe("zaid");
    expect(getSeasonLabel(getSeasonFor("2026-04-01"), "2026-04-01")).toBe(
      "Zaid 2026"
    );
    expect(getSeasonFor("2026-05-31").id).toBe("zaid");

    expect(getSeasonFor("2026-06-01").id).toBe("kharif");
    expect(getSeasonLabel(getSeasonFor("2026-06-01"), "2026-06-01")).toBe(
      "Kharif 2026"
    );
    expect(getSeasonFor("2026-10-31").id).toBe("kharif");

    expect(getSeasonFor("2026-11-01").id).toBe("rabi");
    expect(getSeasonLabel(getSeasonFor("2026-11-01"), "2026-11-01")).toBe(
      "Rabi 2026-27"
    );
  });

  it("maps next season cycle Rabi -> Zaid -> Kharif -> Rabi", () => {
    expect(getNextSeason("2025-12-12").id).toBe("zaid");
    expect(getNextSeason("2026-05-01").id).toBe("kharif");
    expect(getNextSeason("2026-08-15").id).toBe("rabi");
  });

  it("computes daysUntilNextSeason accurately on boundaries and year change", () => {
    expect(daysUntilNextSeason("2026-03-31")).toBe(1);
    expect(daysUntilNextSeason("2026-05-31")).toBe(1);
    expect(daysUntilNextSeason("2026-10-31")).toBe(1);
    expect(daysUntilNextSeason("2025-12-12")).toBe(110);
    // Dec 31, 2025 -> Apr 1, 2026 (non-leap Feb = 28 days): 1 + 31 + 28 + 31 = 91
    expect(daysUntilNextSeason("2025-12-31")).toBe(91);
    // Dec 31, 2023 -> Apr 1, 2024 (leap Feb = 29 days): 1 + 31 + 29 + 31 = 92
    expect(daysUntilNextSeason("2023-12-31")).toBe(92);
  });

  it("uses Asia/Kolkata date regardless of UTC offset and honors dev-only ?today= override", () => {
    // 2026-03-31T19:00:00Z is 2026-04-01 00:30 IST
    const istNextDay = new Date("2026-03-31T19:00:00Z");
    expect(getToday({ now: istNextDay, search: "", nodeEnv: "production" })).toBe(
      "2026-04-01"
    );

    expect(
      getToday({
        now: istNextDay,
        search: "?today=2025-12-12",
        nodeEnv: "development",
      })
    ).toBe("2025-12-12");

    expect(
      getToday({
        now: istNextDay,
        search: "?today=2025-12-12",
        nodeEnv: "production",
      })
    ).toBe("2026-04-01");

    // Invalid override ignored gracefully
    expect(
      getToday({
        now: istNextDay,
        search: "?today=2026-02-30",
        nodeEnv: "development",
      })
    ).toBe("2026-04-01");
  });

  it("formats dates cleanly for hi-IN and en-IN and exposes C3 crop stub", () => {
    const enLabel = formatDateForLocale("2025-12-12", "en", "full");
    const hiLabel = formatDateForLocale("2025-12-12", "hi", "full");
    expect(enLabel).toContain("12");
    expect(enLabel).toContain("2025");
    expect(hiLabel).toContain("12");
    expect(getCropsInSeason("rabi")).toContain("wheat");
    expect(getCropsInSeason("kharif")).toContain("soybean");
  });
});
