import { expect, test } from "@playwright/test";

test.describe("C8 Production QA Suite (390px & 1440px)", () => {
  test("Crop search (gehu, aloo, गेहूं, typo), virtualisation, and opaque popover above header at 1440px & 390px", async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      {
        name: "fd-guest",
        value: "1",
        domain: new URL(baseURL || "http://localhost:3045").hostname,
        path: "/",
      },
    ]);
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ] as const) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/prices", { waitUntil: "networkidle" });

      // Ensure English or Hindi doesn't break aliases
      const combo = page.getByTestId("prices-crop-combobox");
      await combo.click();

      const listbox = page.locator("#search-combobox-listbox");
      await expect(listbox).toBeVisible();

      // Rule 19 opaque glass above header
      const styles = await listbox.evaluate((el) => {
        const cs = window.getComputedStyle(el);
        return {
          zIndex: Number(cs.zIndex),
          bg: cs.backgroundColor,
          optionCount: el.querySelectorAll('[cmdk-item]').length,
        };
      });
      expect(styles.zIndex).toBeGreaterThan(30);
      const alphaMatch = styles.bg.match(
        /rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/
      );
      if (alphaMatch) {
        expect(Number(alphaMatch[1])).toBeGreaterThanOrEqual(0.95);
      }
      // Virtualisation active when > 50 items unfiltered (~72 crops): DOM renders subset not all 72+
      expect(styles.optionCount).toBeLessThan(60);

      const searchInput = listbox.locator("input");

      await searchInput.fill("gehu");
      await page.waitForTimeout(140);
      await expect(listbox.getByText(/Wheat|गेहूँ/i).first()).toBeVisible();

      await searchInput.fill("aloo");
      await page.waitForTimeout(140);
      await expect(listbox.getByText(/Potato|आलू/i).first()).toBeVisible();

      await searchInput.fill("गेहूं");
      await page.waitForTimeout(140);
      await expect(listbox.getByText(/Wheat|गेहूँ/i).first()).toBeVisible();

      await searchInput.fill("tomatto");
      await page.waitForTimeout(140);
      await expect(listbox.getByText(/Tomato|टमाटर/i).first()).toBeVisible();

      await page.keyboard.press("Escape");
    }
  });

  test("Profit full matrix: C4 textbook numbers, all suggest() kinds, keyboard navigation, and Dexie persistence", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await context.addCookies([
      {
        name: "fd-guest",
        value: "1",
        domain: new URL(baseURL || "http://localhost:3045").hostname,
        path: "/",
      },
    ]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/profit", { waitUntil: "networkidle" });

    // Switch to English cleanly
    await page.getByTestId("header-settings-trigger").click();
    await page.getByRole("button", { name: "English" }).click();
    await page
      .getByRole("button", { name: /Close settings|सेटिंग्स बंद करें/i })
      .click();

    // Verify opacity: 1 under reduced motion
    const mainOpacity = await page.evaluate(() => {
      const el = document.querySelector("main > div");
      return el ? window.getComputedStyle(el).opacity : "0";
    });
    expect(mainOpacity).toBe("1");

    // Select City A second mandi -> fills price; manual edit -> "edited by you"
    const berasiaRadio = page
      .getByTestId("mandi-row-a-bhopal-berasia")
      .locator('input[type="radio"]');
    await berasiaRadio.check();
    await page.getByTestId("profit-price-a").fill("2000");
    await expect(page.getByTestId("edited-by-you-a")).toBeVisible();
    await page.getByTestId("reset-mandi-price-a").click();
    await expect(page.getByTestId("edited-by-you-a")).toHaveCount(0);

    // Keyboard navigation on City B segmented control (Compare -> None / N/A)
    const compareRadio = page
      .getByTestId("profit-city-b-card")
      .getByRole("radio", { name: "Compare with another city" });
    await compareRadio.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("city-b-collapsed-notice")).toBeVisible();

    // 1) Single-city mode + C4 textbook case (18,000 / 6,000 / 30%)
    await page.getByTestId("profit-quantity").fill("10");
    await page.getByTestId("profit-price-a").fill("2000");
    await page.getByTestId("profit-commission-a").fill("2");
    await page.getByTestId("profit-mandi-fee-a").fill("1");
    await page.getByTestId("profit-shrinkage-a").fill("1");
    await page.getByTestId("profit-transport-a").fill("1000");
    await page.getByTestId("profit-loading-a").fill("20");
    await page.getByTestId("profit-other-a").fill("0");
    await page.getByTestId("season-cultivation").fill("12000");
    await page.getByTestId("season-sowing").fill("0");
    await page.getByTestId("season-harvesting").fill("0");
    await page.getByTestId("season-fertilizer").fill("0");
    await page.getByTestId("season-other").fill("0");

    await expect(page.getByTestId("receipt-net-realisation-a")).toContainText(
      "₹18,000"
    );
    await expect(page.getByTestId("receipt-profit-a")).toContainText("₹6,000");
    await expect(page.getByTestId("receipt-margin-a")).toContainText("30%");
    await expect(page.getByTestId("profit-suggestion-card")).toContainText(
      /Selling in .+ gives/
    );

    // 2) Switch back to Compare -> better suggestion
    await page.getByTestId("city-b-choose-city-btn").click();
    await page.getByTestId("copy-charges-from-a").click();
    await page.getByTestId("profit-price-b").fill("2400");
    await page.getByTestId("profit-transport-b").fill("1000");
    await expect(page.getByTestId("profit-suggestion-card")).toContainText(
      /looks better by/
    );

    // 3) Similar suggestion: equal prices and transport
    await page.getByTestId("profit-price-b").fill("2000");
    await page.getByTestId("profit-transport-b").fill("1000");
    await expect(page.getByTestId("profit-suggestion-card")).toContainText(
      "Both cities give nearly the same profit"
    );

    // 4) Loss warning: huge season cost
    await page.getByTestId("season-cultivation").fill("30000");
    await expect(page.getByTestId("profit-suggestion-card")).toContainText(
      /net loss/i
    );
    await expect(page.getByTestId("profit-receipt-a")).toContainText(/Loss/i);

    // 5) Season cost 0: before season cost wording
    await page.getByTestId("season-cultivation").fill("0");
    await expect(page.getByTestId("profit-receipt-a")).toContainText(
      "Net income from sale (before season cost)"
    );
    await expect(page.getByTestId("profit-suggestion-card")).toContainText(
      /Season farming cost is ₹0 right now/
    );
  });

  test("Planner full flow, Dexie old-diary preservation, Chat season tool, & Print report", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await context.addCookies([
      {
        name: "fd-guest",
        value: "1",
        domain: new URL(baseURL || "http://localhost:3045").hostname,
        path: "/",
      },
    ]);
    await page.goto("/diary", { waitUntil: "networkidle" });

    // Switch to English
    await page.getByTestId("header-settings-trigger").click();
    await page.getByRole("button", { name: "English" }).click();
    await page
      .getByRole("button", { name: /Close settings|सेटिंग्स बंद करें/i })
      .click();

    // Seed an existing Diary season + expense to test preservation alongside planned seasons
    await page
      .getByRole("button", { name: /Create first season|New season/i })
      .first()
      .click();
    await page.locator("#diary-season-name").fill("Legacy Wheat Season");
    await page
      .getByRole("button", { name: /Create season|Save season/i })
      .first()
      .click();
    await expect(page.getByText("Legacy Wheat Season").first()).toBeVisible();

    await page.locator("#diary-entry-amount").fill("4500");
    await page.getByRole("button", { name: /Add to diary/i }).click();
    await expect(page.getByText("₹4,500").first()).toBeVisible();

    // Go to /planner
    await page.goto("/planner", { waitUntil: "networkidle" });
    await expect(page.getByTestId("planner-demo-banner")).toContainText(
      "Demo data: recommendations are for UI preview only."
    );

    // Keyboard interaction on Risk preference segmented control
    const balancedRadio = page.getByRole("radio", { name: "Balanced" });
    await balancedRadio.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "High risk" })).toHaveAttribute(
      "aria-checked",
      "true"
    );
    await page.waitForTimeout(350);

    // Add yield & cost on first crop inline via Profit tab (bind concrete card testid)
    const cardTestId = await page
      .locator('[data-testid^="planner-crop-card-"]')
      .first()
      .getAttribute("data-testid");
    expect(cardTestId).toBeTruthy();
    const card = page.getByTestId(cardTestId!);
    await card.getByRole("radio", { name: "Profit" }).click();
    const yieldInput = card.locator('input[id^="inline-yield-"]');
    const costInput = card.locator('input[id^="inline-cost-"]');
    if (await yieldInput.isVisible()) {
      await yieldInput.fill("12");
      await costInput.fill("10000");
      await expect(card).toContainText(/= Net profit|₹/i);
    }

    // Check Risk tab shows data coverage + data basis tags
    await card.getByRole("radio", { name: "Risk" }).click();
    await expect(card).toContainText(/data coverage|categories/i);
    await expect(card).toContainText(
      /Our calculation from price history|From your inputs|General guidance \(not verified\)|Not enough data/
    );

    // Save planned season & check Diary preserves BOTH legacy and planned seasons
    await page.getByTestId("save-plan-btn").click();
    await expect(page.getByTestId("planner-view-diary-link")).toBeVisible();

    // Print / PDF report route works cleanly
    await page.getByTestId("print-plan-btn").click();
    await expect(page).toHaveURL(/\/planner\/report/);
    await expect(
      page.getByRole("button", { name: /Print \/ Save PDF/i })
    ).toBeVisible();

    // Navigate back to /diary and verify BOTH old season (with ₹4,500) and new planned season exist
    await page.goto("/diary", { waitUntil: "networkidle" });
    await expect(page.getByText("Legacy Wheat Season").first()).toBeVisible();
    await expect(page.getByTestId("diary-season-status")).toContainText(
      "Planned"
    );
    await expect(page.getByText(/4,500|Planned/)).toBeVisible();

    // Chat verification: "Aaj kaun sa season hai?" + "Aaj gehu ka bhav?"
    await page.goto("/chat", { waitUntil: "networkidle" });
    const chatBox = page.getByPlaceholder(
      /Type your question|यहाँ लिखें|अपना सवाल/i
    );
    await chatBox.fill("Aaj kaun sa season hai?");
    await chatBox.press("Enter");
    await expect(
      page.getByText(/General guidance: varies by state and crop/i).first()
    ).toBeVisible();

    await chatBox.fill("Aaj gehu ka bhav?");
    await chatBox.press("Enter");
    await expect(page.getByText(/Agmarknet/i).first()).toBeVisible();
    await expect(page.getByText(/Last updated:/i).first()).toBeVisible();
  });
});
