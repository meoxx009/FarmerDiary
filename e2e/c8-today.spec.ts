import { expect, test } from "@playwright/test";

const BOUNDARY_CASES = [
  {
    today: "2025-12-12",
    currentLabel: "Rabi 2025-26",
    diarySeason: /Rabi/i,
    diaryYear: "2025-26",
    nextLabel: "Zaid 2026",
  },
  {
    today: "2026-04-01",
    currentLabel: "Zaid 2026",
    diarySeason: /Zaid/i,
    diaryYear: "2026",
    nextLabel: "Kharif 2026",
  },
  {
    today: "2026-06-01",
    currentLabel: "Kharif 2026",
    diarySeason: /Kharif/i,
    diaryYear: "2026",
    nextLabel: "Rabi 2026-27",
  },
  {
    today: "2026-11-01",
    currentLabel: "Rabi 2026-27",
    diarySeason: /Rabi/i,
    diaryYear: "2026-27",
    nextLabel: "Zaid 2027",
  },
] as const;

test.describe("C8 Dev ?today= Boundary Suite", () => {
  test.skip(
    process.env.C8_TODAY_DEV !== "1",
    "Requires NODE_ENV=development server with C8_TODAY_DEV=1"
  );

  for (const b of BOUNDARY_CASES) {
    test(`?today=${b.today}: SeasonChip, Home strip, Diary default, and Planner next season match (${b.currentLabel} -> ${b.nextLabel})`, async ({
      page,
    }) => {
      // Set English cleanly once via Settings on 1440px
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/home?today=${b.today}`, { waitUntil: "networkidle" });

      await page.getByTestId("header-settings-trigger").click();
      await page.getByRole("button", { name: "English" }).click();
      await page
        .getByRole("button", { name: /Close settings|सेटिंग्स बंद करें/i })
        .click();

      // Desktop 1440px: SeasonChip + Home SeasonStrip
      await expect(page.getByTestId("season-chip")).toContainText(
        b.currentLabel
      );
      await expect(page.getByText(b.currentLabel).first()).toBeVisible();
      await expect(page.getByText(b.nextLabel).first()).toBeVisible();

      // Mobile 390px: SeasonChip mobile compact renders without overflow
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByTestId("season-chip-mobile")).toBeVisible();
      const overflow390 = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflow390).toBe(false);

      // Diary default season matches ?today=
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/diary?today=${b.today}`, { waitUntil: "networkidle" });
      await page
        .getByRole("button", { name: /Create first season|New season/i })
        .first()
        .click();
      await expect(page.locator("#diary-season-year")).toHaveValue(b.diaryYear);

      // Planner planning season defaults to next season for ?today=
      await page.goto(`/planner?today=${b.today}`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("planner-context-line")).toContainText(
        b.currentLabel
      );
      await expect(page.getByTestId("planner-context-line")).toContainText(
        b.nextLabel
      );
    });
  }

  test("Chat uses injected ?today=2026-04-01 date & season on 'Aaj kaun sa season hai?'", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/chat?today=2026-04-01", { waitUntil: "networkidle" });

    await page.getByTestId("header-settings-trigger").click();
    await page.getByRole("button", { name: "English" }).click();
    await page
      .getByRole("button", { name: /Close settings|सेटिंग्स बंद करें/i })
      .click();

    const chatBox = page.getByPlaceholder(
      /Type your question|यहाँ लिखें|अपना सवाल/i
    );
    await chatBox.fill("Aaj kaun sa season hai?");
    await chatBox.press("Enter");

    await expect(page.getByText(/Zaid 2026/i).first()).toBeVisible();
    await expect(page.getByText(/2026-04-01/).first()).toBeVisible();

    await chatBox.fill("Aaj gehu ka bhav?");
    await chatBox.press("Enter");
    await expect(page.getByText(/Agmarknet/i).first()).toBeVisible();
    await expect(page.getByText(/Last updated:/i).first()).toBeVisible();
  });
});
