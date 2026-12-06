import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs", "qa-screenshots");
mkdirSync(SCREENSHOT_DIR, { recursive: true });

const MANDATORY_AI_DISCLAIMER =
  "AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling.";

const AUDIT_ROUTES = [
  { slug: "landing", path: "/", ai: false, mockPriceOrData: false },
  { slug: "start", path: "/start", ai: false, mockPriceOrData: false },
  { slug: "home", path: "/home", ai: true, mockPriceOrData: true },
  { slug: "prices", path: "/prices", ai: false, mockPriceOrData: true },
  { slug: "profit", path: "/profit", ai: true, mockPriceOrData: true },
  { slug: "planner", path: "/planner", ai: true, mockPriceOrData: true },
  { slug: "diary", path: "/diary", ai: false, mockPriceOrData: false },
  { slug: "diary-report", path: "/diary/report", ai: false, mockPriceOrData: false },
  { slug: "advice", path: "/advice", ai: true, mockPriceOrData: true },
  { slug: "disease", path: "/disease", ai: false, mockPriceOrData: false },
  { slug: "warehouse", path: "/warehouse", ai: false, mockPriceOrData: true },
  { slug: "weather", path: "/weather", ai: false, mockPriceOrData: false },
  { slug: "chat", path: "/chat", ai: true, mockPriceOrData: false },
] as const;

test.describe("FarmerDiary Phase 18 QA & Smoke Suite", () => {
  test("main smoke flow: Landing -> Start -> Home -> Prices -> Profit -> Advice -> Chat", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Landing -> Sign up -> Guest Preview -> Start
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByTestId("landing-hero-start-cta").click();
    await expect(page).toHaveURL(/\/signup/);
    await page.getByTestId("auth-guest-btn").click();
    await expect(page).toHaveURL(/\/start/);

    // 2. Onboarding Step 1: English
    await page.getByRole("radio", { name: /English/i }).click();
    await page.getByRole("button", { name: /Continue|Next/i }).click();

    // 3. Onboarding Step 2: Manual location (MP / Bhopal defaults)
    await expect(page.getByText(/Manual|State/i).first()).toBeVisible();
    await page.getByRole("button", { name: /Continue|Next/i }).click();

    // 4. Onboarding Step 3: Pick Wheat -> Finish
    await page.getByRole("radio", { name: /Wheat|गेहूँ/i }).first().click();
    await page.getByRole("button", { name: /Finish|Get started/i }).click();
    await expect(page).toHaveURL(/\/home/, { timeout: 15_000 });

    // 5. Home checks
    await expect(page.getByText(MANDATORY_AI_DISCLAIMER).first()).toBeVisible();
    await expect(page.getByText(/Last updated:/i).first()).toBeVisible();
    await expect(page.getByText("Demo data").first()).toBeVisible();

    // 6. Prices
    await page.goto("/prices", { waitUntil: "networkidle" });
    await expect(page.getByText(/Last updated:/i).first()).toBeVisible();
    await expect(page.getByText("Demo data").first()).toBeVisible();

    // 7. Profit compare
    await page.goto("/profit", { waitUntil: "networkidle" });
    await expect(page.getByText(/Net per quintal/i).first()).toBeVisible();
    await expect(page.getByText(MANDATORY_AI_DISCLAIMER).first()).toBeVisible();

    // 8. Advice
    await page.goto("/advice", { waitUntil: "networkidle" });
    await expect(
      page.getByText(/Expected price after storage >/i).first()
    ).toBeVisible();
    await expect(page.getByText(MANDATORY_AI_DISCLAIMER).first()).toBeVisible();

    // 9. Chat
    await page.goto("/chat", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Aaj gehu ka bhav?" }).click();
    await expect(page.getByText(/Agmarknet/i).first()).toBeVisible();
    await expect(page.getByText(MANDATORY_AI_DISCLAIMER).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("PWA manifest, icons, service worker, Settings menu, Lite visuals & Delete all my data", async ({
    page,
    context,
    baseURL,
    request,
  }) => {
    const domain = new URL(baseURL || "http://localhost:3045").hostname;
    await context.addCookies([
      { name: "fd-guest", value: "1", domain, path: "/" },
    ]);
    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestJson = (await manifestRes.json()) as {
      name?: string;
      theme_color?: string;
      icons?: unknown[];
    };
    expect(manifestJson.name).toBe("FarmerDiary");
    expect(manifestJson.theme_color).toBe("#FAF8F3");
    expect(Array.isArray(manifestJson.icons) && manifestJson.icons.length).toBeGreaterThanOrEqual(2);

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);

    const iconRes = await request.get("/icons/icon-192.png");
    expect(iconRes.status()).toBe(200);

    const removedRoute = `/${"about"}`;

    // Verify temporary redirect to /home and zero dead links to removed route
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(removedRoute, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/home/);
    await expect(page.locator(`a[href="${removedRoute}"]`)).toHaveCount(0);

    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator(`a[href="${removedRoute}"]`)).toHaveCount(0);
    await expect(page.locator("footer")).toContainText("FarmerDiary");

    // Verify SeasonChip popover & language toggle updates formatted date
    await page.goto("/home", { waitUntil: "networkidle" });
    const mobileSeasonChip = page.getByTestId("season-chip-mobile");
    await expect(mobileSeasonChip).toBeVisible();
    const hiChipText = await mobileSeasonChip.innerText();
    await mobileSeasonChip.click();
    await expect(page.getByText(/General guidance/i).first()).toBeVisible();
    await page.getByRole("button", { name: /Close season popup|सीज़न पॉपअप बंद करें/i }).click();

    // Open header Settings menu (bottom sheet on mobile 390px)
    const settingsBtn = page.getByTestId("header-settings-trigger");
    await settingsBtn.click();

    await expect(page.getByText(/location, crop, season diary/i)).toBeHidden();
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByText(/location, crop, season diary entries/i)).toBeVisible();

    // Close settings briefly to verify mobile SeasonChip updated to English format
    await page.getByRole("button", { name: /Close settings|सेटिंग्स बंद करें/i }).click();
    const enChipText = await mobileSeasonChip.innerText();
    expect(enChipText).not.toBe(hiChipText);

    await settingsBtn.click();

    const liteSwitch = page.getByRole("switch").first();
    await expect(liteSwitch).toBeVisible();
    const beforeState = await liteSwitch.getAttribute("aria-checked");
    if (beforeState !== "true") {
      await liteSwitch.click();
    }
    await expect(page.locator("html")).toHaveAttribute("data-lite-visuals", "true");

    // Delete all my data flow with confirmation dialog
    await page.getByRole("button", { name: /Delete all my data/i }).click();
    await page.getByRole("button", { name: /Yes, delete all/i }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-lite-visuals", "true");

    const storedAfterDelete = await page.evaluate(() => {
      const raw = window.localStorage.getItem("farmerdiary-app-store");
      return raw ? JSON.parse(raw) : null;
    });
    if (storedAfterDelete && typeof storedAfterDelete === "object" && "state" in storedAfterDelete) {
      expect((storedAfterDelete as { state: { district?: string } }).state.district ?? "").toBe("");
    }
  });

  for (const vp of [
    { name: "390", width: 390, height: 844 },
    { name: "1440", width: 1440, height: 900 },
  ] as const) {
    test(`full-route layout, tokens, disclaimers & screenshots at ${vp.name}px`, async ({
      page,
      context,
      baseURL,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await context.addCookies([
        {
          name: "fd-guest",
          value: "1",
          domain: new URL(baseURL || "http://localhost:3045").hostname,
          path: "/",
        },
      ]);

      for (const route of AUDIT_ROUTES) {
        const pageErrors: string[] = [];
        const hydrationErrors: string[] = [];
        const onPageError = (err: Error) => pageErrors.push(err.message);
        const onConsole = (msg: { type: () => string; text: () => string }) => {
          if (msg.type() === "error" && /hydration|did not match/i.test(msg.text())) {
            hydrationErrors.push(msg.text());
          }
        };
        page.on("pageerror", onPageError);
        page.on("console", onConsole);

        await page.goto(route.path, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(750);

        if (route.slug !== "landing") {
          const seasonChip = page.getByTestId(
            vp.width < 768 ? "season-chip-mobile" : "season-chip"
          );
          await expect(
            seasonChip,
            `${route.path} at ${vp.name}px missing visible SeasonChip`
          ).toBeVisible();
        }

        // If weather hit offline upstream in headless run, click Load demo preview if shown
        if (route.slug === "weather") {
          const demoBtn = page.getByRole("button", {
            name: /Load demo preview|डेमो मौसम पूर्वावलोकन देखें/i,
          });
          if (await demoBtn.isVisible().catch(() => false)) {
            await demoBtn.click();
            await page.waitForTimeout(450);
          }
        }

        const metrics = await page.evaluate(() => {
          const docWidth = document.documentElement.scrollWidth;
          const innerWidth = window.innerWidth;
          const forbiddenClasses: string[] = [];
          const badPattern =
            /\b(?:bg-red-|text-red-|bg-orange-|text-orange-|bg-purple-|text-purple-|bg-clip-text)\b/;
          for (const el of document.querySelectorAll("[class]")) {
            const cls = el.getAttribute("class") ?? "";
            if (badPattern.test(cls) && !cls.includes("bg-gradient-to-r from-transparent")) {
              forbiddenClasses.push(cls);
            }
          }
          return {
            docWidth,
            innerWidth,
            bodyText: document.body.innerText,
            forbiddenClasses: forbiddenClasses.slice(0, 3),
          };
        });

        expect(
          metrics.docWidth,
          `${route.path} at ${vp.name}px horizontal overflow: ${metrics.docWidth} > ${metrics.innerWidth}`
        ).toBeLessThanOrEqual(metrics.innerWidth + 1);

        expect(
          metrics.forbiddenClasses,
          `${route.path} forbidden colour classes`
        ).toEqual([]);

        if (route.ai) {
          expect(
            metrics.bodyText,
            `${route.path} missing mandatory AI disclaimer`
          ).toContain(MANDATORY_AI_DISCLAIMER);
        }

        if (route.mockPriceOrData) {
          expect(metrics.bodyText).toContain("Demo data");
          expect(metrics.bodyText).toContain("Last updated:");
        }

        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `${route.slug}-${vp.name}.png`),
          fullPage: false,
        });

        page.off("pageerror", onPageError);
        page.off("console", onConsole);
        expect(pageErrors, `${route.path} uncaught page errors`).toEqual([]);
        expect(hydrationErrors, `${route.path} hydration errors`).toEqual([]);
      }
    });
  }

  test("C3: searchable crop & location comboboxes, opaque popover above header, and quintal unit gate", async ({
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
    await page.goto("/profit", { waitUntil: "networkidle" });

    // Open CropCombobox on Profit
    const profitCombo = page.getByTestId("profit-crop-combobox");
    await profitCombo.click();

    const listbox = page.locator("#search-combobox-listbox");
    await expect(listbox).toBeVisible();

    // Rule 19 check: z-index above header (30) and opaque >= 96% white background
    const styles = await listbox.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return { zIndex: Number(cs.zIndex), backgroundColor: cs.backgroundColor };
    });
    expect(styles.zIndex).toBeGreaterThan(30);
    const alphaMatch = styles.backgroundColor.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/);
    if (alphaMatch) {
      expect(Number(alphaMatch[1])).toBeGreaterThanOrEqual(0.95);
    }

    // Search "tomatto" -> Tomato, empty query -> empty state, then pick Coconut -> unit gate
    const searchInput = listbox.locator("input");
    await searchInput.fill("tomatto");
    await page.waitForTimeout(150);
    await expect(listbox.getByText(/Tomato|टमाटर/i).first()).toBeVisible();

    await searchInput.fill("zzzz_missing_crop");
    await page.waitForTimeout(150);
    await expect(listbox.getByText(/No matching|कोई विकल्प नहीं मिला/i)).toBeVisible();

    await searchInput.fill("nariyal");
    await page.waitForTimeout(150);
    await listbox.getByText(/Coconut|नारियल/i).first().click();

    await expect(
      page.getByText("Profit calculation is available only for quintal-priced crops")
    ).toBeVisible();

    // Capture opaque popover open screenshot on Prices desktop & mobile
    await page.goto("/prices", { waitUntil: "networkidle" });
    await page.getByTestId("prices-crop-combobox").click();
    await page.waitForTimeout(150);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "prices-combobox-1440.png"),
      fullPage: false,
    });
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await page.getByTestId("prices-crop-combobox").click();
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "prices-combobox-390.png"),
      fullPage: false,
    });
  });

  test("C5: profit calculator redesign (City B None persistence, mandis panel, C4 textbook ledger, no NaN, screenshots)", async ({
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

    // Regression guard: PageTransition must reach opacity: 1 even under reduced motion
    const pageOpacity = await page.evaluate(() => {
      const el = document.querySelector("main > div");
      return el ? window.getComputedStyle(el).opacity : "0";
    });
    expect(pageOpacity).toBe("1");

    // Switch UI language to English via header Settings menu
    await page.getByTestId("header-settings-trigger").click();
    await page.getByRole("button", { name: "English" }).click();
    await page.getByRole("button", { name: /Close settings|सेटिंग्स बंद करें/i }).click();

    // Verify Mandis in City A panel, Highest modal badge, and selecting another mandi
    const panelA = page.getByTestId("city-mandis-panel-a");
    await expect(panelA).toBeVisible();
    await expect(panelA.getByText("Highest modal here").first()).toBeVisible();

    const secondMandiRadio = page
      .getByTestId("mandi-row-a-bhopal-berasia")
      .locator('input[type="radio"]');
    await secondMandiRadio.check();
    await expect(secondMandiRadio).toBeChecked();

    // Edit price manually -> "edited by you" appears; reset restores modal
    const priceInputA = page.getByTestId("profit-price-a");
    await priceInputA.fill("2100");
    await expect(page.getByTestId("edited-by-you-a")).toBeVisible();
    await page.getByTestId("reset-mandi-price-a").click();
    await expect(page.getByTestId("edited-by-you-a")).toHaveCount(0);

    // Toggle ON "Same as calculator crop": changing crop in panel A updates calculator crop
    await page.getByTestId("profit-city-a-panel-crop").click();
    const listbox = page.locator("#search-combobox-listbox");
    await listbox.locator("input").fill("tomato");
    await page.waitForTimeout(150);
    await listbox.getByText("Tomato").first().click();
    await expect(page.getByTestId("profit-crop-combobox")).toContainText("Tomato");

    // Switch back to Wheat from top calculator combobox
    await page.getByTestId("profit-crop-combobox").click();
    await listbox.locator("input").fill("wheat");
    await page.waitForTimeout(150);
    await listbox.getByText("Wheat").first().click();
    await expect(page.getByTestId("profit-crop-combobox")).toContainText("Wheat");

    // Select None / N/A on City B and verify persistence across reload
    await page
      .getByTestId("profit-city-b-card")
      .getByRole("radio", { name: "None / N/A" })
      .click();
    await expect(page.getByTestId("city-b-collapsed-notice")).toBeVisible();
    await expect(page.getByTestId("profit-receipt-b")).toHaveCount(0);

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByTestId("city-b-collapsed-notice")).toBeVisible();
    await expect(page.getByTestId("profit-receipt-b")).toHaveCount(0);

    // Enter C4 textbook test case into City A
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

    await expect(page.getByTestId("receipt-net-realisation-a")).toContainText("₹18,000");
    await expect(page.getByTestId("receipt-profit-a")).toContainText("₹6,000");
    await expect(page.getByTestId("receipt-margin-a")).toContainText("30%");

    // Empty numeric input should never yield NaN / Infinity
    await page.getByTestId("profit-loading-a").fill("");
    const bodyTextEmptyInput = await page.evaluate(() => document.body.innerText);
    expect(bodyTextEmptyInput).not.toContain("NaN");
    expect(bodyTextEmptyInput).not.toContain("Infinity");
    await page.getByTestId("profit-loading-a").fill("20");

    await page.getByTestId("profit-receipt-a").scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "profit-c5-single-1440.png"),
      fullPage: false,
    });

    // Restore Compare mode on City B, Copy charges from A, verify two receipts
    await page.getByTestId("city-b-choose-city-btn").click();
    await expect(page.getByTestId("profit-receipt-b")).toBeVisible();
    await page.getByTestId("copy-charges-from-a").click();
    await page.getByTestId("profit-comparison-banner").scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "profit-1440.png"),
      fullPage: false,
    });

    // Mobile 390px overflow & receipt screenshot
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(mobileOverflow).toBe(false);
    await page.getByTestId("profit-receipt-a").scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "profit-390.png"),
      fullPage: false,
    });
  });

  test("C7: Season Planner flow (SeasonChip CTA, demo banner, missing inputs, risk coverage, riskPreference reorder, drawers, Diary planned season, screenshots)", async ({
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
    await page.goto("/home", { waitUntil: "networkidle" });

    // Switch to English via Settings so English C7 strings are verified cleanly
    await page.getByTestId("header-settings-trigger").click();
    await page.getByRole("button", { name: "English" }).click();
    await page.getByRole("button", { name: /Close settings|सेटिंग्स बंद करें/i }).click();

    // Open SeasonChip and click "Plan next season"
    await page.getByTestId("season-chip").click();
    await page.getByTestId("season-chip-plan-btn").click();
    await expect(page).toHaveURL(/\/planner/);

    // Demo banner, context line, and no forbidden copy
    await expect(page.getByTestId("planner-demo-banner")).toContainText(
      "Demo data: recommendations are for UI preview only."
    );
    await expect(page.getByTestId("planner-context-line")).toContainText(
      /starts in \d+ days/i
    );
    await expect(page.getByTestId("planner-top-card")).toBeVisible();
    await expect(page.getByTestId("planner-top-card")).toContainText(
      "Relatively stronger on past data:"
    );
    await expect(page.getByTestId("planner-top-card")).toContainText(
      "Add yield and cost to see a profit estimate."
    );

    const plannerText = await page.evaluate((disclaimer) => {
      return document.body.innerText
        .replaceAll(disclaimer, "")
        .replaceAll(disclaimer.toUpperCase(), "");
    }, MANDATORY_AI_DISCLAIMER);
    expect(plannerText.toLowerCase()).not.toContain("guaranteed");
    expect(plannerText.toLowerCase()).not.toContain("will earn");
    expect(plannerText.toLowerCase()).not.toContain("sure profit");

    // Verify Risk tab shows missing categories excluded & coverage shown
    await page
      .locator('[data-testid^="planner-crop-card-"]')
      .first()
      .getByRole("radio", { name: "Risk" })
      .click();
    await expect(
      page.locator('[data-testid^="tab-risk-"]').first()
    ).toContainText(/Data coverage:/);
    await expect(
      page.locator('[data-testid^="tab-risk-"]').first()
    ).toContainText("Not enough data");

    // Switch risk preference to "Low risk" and verify ranking formula updates
    await page.getByRole("radio", { name: "Low risk" }).click();
    await page.waitForTimeout(250);
    await page.getByTestId("why-ranking-btn").click();
    await expect(page.getByTestId("why-ranking-drawer")).toContainText(
      "λ = 0.8"
    );
    await page.getByTestId("why-ranking-drawer").getByRole("button", { name: "Close" }).click();

    // Open "How is the risk score calculated?" drawer
    await page.getByTestId("how-risk-btn").click();
    await expect(page.getByTestId("how-risk-drawer")).toContainText(
      "This is FarmerDiary's indicative score, not an official rating."
    );
    await page.getByTestId("how-risk-drawer").getByRole("button", { name: "Close" }).click();

    // Verify AI explanation in Basic mode
    await expect(page.getByTestId("planner-ai-summary")).toContainText("Basic mode");

    // Save plan to Diary and verify it appears cleanly on /diary with Planned badge
    await page.getByTestId("save-plan-btn").click();
    await expect(page.getByTestId("planner-view-diary-link")).toBeVisible();
    await page.getByTestId("planner-view-diary-link").click();
    await expect(page).toHaveURL(/\/diary/);
    await expect(page.getByTestId("diary-season-status")).toContainText("Planned");
  });
});
