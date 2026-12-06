import { describe, expect, it } from "vitest";
import { getDictionary } from "../index";

const MANDATORY_AI_BANNER =
  "AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling.";

describe("i18n dictionaries", () => {
  it("provides both hi and en dictionaries with matching structure", () => {
    const hi = getDictionary("hi");
    const en = getDictionary("en");

    expect(Object.keys(hi)).toEqual(Object.keys(en));
    expect(Object.keys(hi.nav)).toEqual(Object.keys(en.nav));
    expect(Object.keys(hi.location)).toEqual(Object.keys(en.location));
    expect(Object.keys(hi.shell)).toEqual(Object.keys(en.shell));
    expect(Object.keys(hi.routes)).toEqual(Object.keys(en.routes));
    expect(Object.keys(hi.landingPage)).toEqual(Object.keys(en.landingPage));
    expect(Object.keys(hi.onboarding)).toEqual(Object.keys(en.onboarding));
    expect(Object.keys(hi.homeBanner)).toEqual(Object.keys(en.homeBanner));
    expect(Object.keys(hi.homeDashboard)).toEqual(Object.keys(en.homeDashboard));
    expect(Object.keys(hi.pricesPage)).toEqual(Object.keys(en.pricesPage));
    expect(Object.keys(hi.profitPage)).toEqual(Object.keys(en.profitPage));
    expect(Object.keys(hi.diaryPage)).toEqual(Object.keys(en.diaryPage));
    expect(Object.keys(hi.diaryPage.seasonTypes)).toEqual(
      Object.keys(en.diaryPage.seasonTypes)
    );
    expect(Object.keys(hi.diaryPage.categories)).toEqual(
      Object.keys(en.diaryPage.categories)
    );
    expect(Object.keys(hi.advicePage)).toEqual(Object.keys(en.advicePage));
    expect(Object.keys(hi.advicePage.tabs)).toEqual(
      Object.keys(en.advicePage.tabs)
    );
    expect(Object.keys(hi.advicePage.volatilityLevels)).toEqual(
      Object.keys(en.advicePage.volatilityLevels)
    );
    expect(Object.keys(hi.diseasePage)).toEqual(Object.keys(en.diseasePage));
    expect(Object.keys(hi.warehousePage)).toEqual(Object.keys(en.warehousePage));
    expect(Object.keys(hi.weatherPage)).toEqual(Object.keys(en.weatherPage));
    expect(Object.keys(hi.weatherPage.seasonTypes)).toEqual(
      Object.keys(en.weatherPage.seasonTypes)
    );
    expect(Object.keys(hi.weatherPage.conditions)).toEqual(
      Object.keys(en.weatherPage.conditions)
    );
    expect(Object.keys(hi.chatPage)).toEqual(Object.keys(en.chatPage));
    expect(Object.keys(hi.settings)).toEqual(Object.keys(en.settings));
    expect(Object.keys(hi.seasonUi)).toEqual(Object.keys(en.seasonUi));
    expect(Object.keys(hi.combobox)).toEqual(Object.keys(en.combobox));
    expect(Object.keys(hi.combobox.categories)).toEqual(
      Object.keys(en.combobox.categories)
    );
    expect(Object.keys(hi.design)).toEqual(Object.keys(en.design));
    expect(Object.keys(hi.design.sections)).toEqual(Object.keys(en.design.sections));
    expect(Object.keys(hi.design.tokens)).toEqual(Object.keys(en.design.tokens));
    expect(hi.brand.name).toBe("FARMERDIARY");
    expect(en.brand.name).toBe("FARMERDIARY");
  });

  it("includes the exact mandatory AI disclaimer banner", () => {
    expect(getDictionary("hi").foundation.aiBanner).toBe(MANDATORY_AI_BANNER);
    expect(getDictionary("en").foundation.aiBanner).toBe(MANDATORY_AI_BANNER);
  });
});
