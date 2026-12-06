import { expect, test, type Page } from "@playwright/test";

const MANDATORY_AI_DISCLAIMER =
  "AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling.";

async function switchLandingLocale(page: Page, target: "hi" | "en") {
  const btn = page.getByTestId(`landing-lang-${target}`);
  if (await btn.isVisible().catch(() => false)) {
    await btn.click();
  }
}

async function completeOnboarding(page: Page) {
  await expect(page).toHaveURL(/\/start/);
  await page.getByRole("radio", { name: /English/i }).click();
  await page.getByRole("button", { name: /Continue|Next|आगे/i }).click();
  await expect(page.getByText(/Manual|State|राज्य/i).first()).toBeVisible();
  await page.getByRole("button", { name: /Continue|Next|आगे/i }).click();
  await page.getByRole("radio", { name: /Wheat|गेहूँ/i }).first().click();
  await page.getByRole("button", { name: /Finish|Get started|शुरू/i }).click();
}

for (const vp of [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
] as const) {
  test.describe(`Integration & Auth Flows (${vp.name}px)`, () => {
    test(`4a) Landing layout, 3-line H1 (HI/EN), zero top active nav, branch switch, lime < 3%, single disclaimer, no "live"`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/", { waitUntil: "networkidle" });

      for (const locale of ["hi", "en"] as const) {
        await switchLandingLocale(page, locale);
        await page.waitForTimeout(250);

        const audit = await page.evaluate((disclaimer) => {
          // 1. Horizontal overflow
          const docWidth = document.documentElement.scrollWidth;
          const innerWidth = window.innerWidth;

          // 2. Section overlap check
          const sections = Array.from(
            document.querySelectorAll("main section")
          ) as HTMLElement[];
          const overlaps: string[] = [];
          for (let i = 0; i < sections.length - 1; i += 1) {
            const a = sections[i].getBoundingClientRect();
            const b = sections[i + 1].getBoundingClientRect();
            if (a.bottom > b.top + 2) {
              overlaps.push(
                `${sections[i].id}(${Math.round(a.bottom)}) > ${sections[i + 1].id}(${Math.round(b.top)})`
              );
            }
          }

          // 3. Hero H1 3 clean single lines (check actual text nodes don't wrap)
          const h1Spans = Array.from(
            document.querySelectorAll('[data-testid="landing-hero-h1"] > span')
          ) as HTMLElement[];
          const lineMetrics = h1Spans.map((sp) => {
            const walker = document.createTreeWalker(sp, NodeFilter.SHOW_TEXT);
            const rects: DOMRect[] = [];
            let node: Node | null = walker.nextNode();
            while (node) {
              if ((node.textContent ?? "").trim()) {
                const r = document.createRange();
                r.selectNodeContents(node);
                for (const rect of Array.from(r.getClientRects())) {
                  if (rect.width > 0 && rect.height > 0) rects.push(rect);
                }
              }
              node = walker.nextNode();
            }
            const tops = new Set(rects.map((r) => Math.round(r.top / 8)));
            return {
              text: sp.innerText.trim(),
              lineBands: tops.size,
              right: Math.round(sp.getBoundingClientRect().right),
            };
          });

          // 4. Nav link active underline count at scrollY = 0
          const activeSpyCount = document.querySelectorAll(
            '[data-testid="landing-navbar"] span.bg-blue'
          ).length;

          // 5. Lime area ratio inside visible document / viewport
          let limeArea = 0;
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          for (const el of document.querySelectorAll("*")) {
            const st = window.getComputedStyle(el);
            if (
              st.backgroundColor === "rgb(205, 242, 43)" &&
              st.visibility !== "hidden" &&
              st.display !== "none"
            ) {
              const r = el.getBoundingClientRect();
              const xOverlap = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
              const yOverlap = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
              limeArea += xOverlap * yOverlap;
            }
          }
          const limePct = (limeArea / Math.max(1, vw * vh)) * 100;

          // 6. Body text checks ("live" word & disclaimer count)
          const bodyText = document.body.innerText;
          const hasLiveWord = /\blive\b/i.test(bodyText);
          const disclaimerMatches = bodyText.split(disclaimer).length - 1;

          return {
            docWidth,
            innerWidth,
            overlaps,
            lineCount: h1Spans.length,
            lineMetrics,
            activeSpyCount,
            limePct,
            hasLiveWord,
            disclaimerMatches,
          };
        }, MANDATORY_AI_DISCLAIMER);

        expect(audit.docWidth).toBeLessThanOrEqual(audit.innerWidth + 1);
        expect(audit.overlaps).toEqual([]);
        expect(audit.lineCount).toBe(3);
        for (const lm of audit.lineMetrics) {
          expect(lm.lineBands).toBe(1);
          expect(lm.right).toBeLessThanOrEqual(audit.innerWidth + 1);
        }
        expect(audit.activeSpyCount).toBe(0);
        expect(audit.limePct).toBeLessThan(3);
        expect(audit.hasLiveWord).toBe(false);
        expect(audit.disclaimerMatches).toBe(1);
      }

      // Branching flow switches branches (AnimatePresence mode="wait" exits over 220ms)
      const caption = page.getByTestId("how-branch-caption");
      const sellCaption = await caption.innerText();
      await page.getByTestId("how-branch-tab-plan").click();
      await expect(caption).not.toHaveText(sellCaption);
      const planCaption = await caption.innerText();
      await page.getByTestId("how-branch-tab-protect").click();
      await expect(caption).not.toHaveText(planCaption);
    });

    test(`4b/4c/4d/4e/4f/4g) Complete auth, guard, open-redirect, feature deep-link, API 401 & delete account (${vp.name}px)`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      // 4f: Protected APIs return 401 without a session
      for (const apiCheck of [
        { method: "POST" as const, path: "/api/chat", data: { message: "Aaj gehu ka bhav?" } },
        { method: "POST" as const, path: "/api/disease", data: {} },
        { method: "POST" as const, path: "/api/planner/explain", data: {} },
        { method: "GET" as const, path: "/api/geo?lat=23.25&lon=77.41" },
      ]) {
        const res =
          apiCheck.method === "GET"
            ? await request.get(apiCheck.path)
            : await request.post(apiCheck.path, { data: apiCheck.data });
        expect(res.status(), `${apiCheck.path} should require session`).toBe(401);
      }

      // 4c: Visiting /profit while signed out -> /login?next=/profit
      await page.goto("/profit", { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/login\?next=%2Fprofit/);

      // 4b: Signup -> Start -> Home -> Avatar & Settings -> Logout (/) -> Login -> Home
      await page.goto("/signup", { waitUntil: "networkidle" });
      await page.locator("#signup-name").fill("Ramesh Kumar");
      await page.locator("#signup-email").fill("ramesh.farmer@example.com");
      await page.locator("#signup-password").fill("KisanPass123!");
      await page.locator("#signup-consent").check();
      await page.getByTestId("auth-signup-submit").click();

      await completeOnboarding(page);
      await expect(page).toHaveURL(/\/home/, { timeout: 15_000 });

      // Verify signed-in landing shows "Open app"
      await page.goto("/", { waitUntil: "networkidle" });
      if (vp.width >= 640) {
        await expect(page.getByTestId("landing-open-app")).toBeVisible();
        await expect(page.getByTestId("landing-login")).toHaveCount(0);
      } else {
        await page.getByTestId("landing-mobile-menu-trigger").click();
        await expect(
          page.getByTestId("landing-mobile-sheet").getByRole("link", {
            name: /Open app|ऐप खोलें/i,
          })
        ).toBeVisible();
        await page.keyboard.press("Escape");
      }

      // Back to /home -> verify header initials avatar ("RK") + Settings menu -> Logout -> /
      await page.goto("/home", { waitUntil: "networkidle" });
      await expect(page.getByTestId("header-user-avatar")).toHaveText("RK");
      await page.getByTestId("header-settings-trigger").click();
      await expect(page.getByTestId("settings-account-section")).toContainText(
        "Ramesh Kumar"
      );
      await expect(page.getByTestId("settings-account-section")).toContainText(
        "ramesh.farmer@example.com"
      );
      await page.getByTestId("settings-logout-btn").click();
      await expect(page).toHaveURL(/\/$/);

      // Logged-out landing shows Log in / Sign up again (NOT Open app)
      if (vp.width >= 640) {
        await expect(page.getByTestId("landing-login")).toBeVisible();
        await expect(page.getByTestId("landing-open-app")).toHaveCount(0);
      }

      // 4c (with onboarded returning user): /profit while signed out -> /login?next=/profit -> after login lands on /profit
      await page.goto("/profit", { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/login\?next=%2Fprofit/);
      await page.locator("#login-email").fill("ramesh.farmer@example.com");
      await page.locator("#login-password").fill("KisanPass123!");
      await page.getByTestId("auth-login-submit").click();
      await expect(page).toHaveURL(/\/profit/, { timeout: 15_000 });

      // Logout again to test returning-user login -> /home and 4d evil redirect ignore
      await page.getByTestId("header-settings-trigger").click();
      await page.getByTestId("settings-logout-btn").click();
      await expect(page).toHaveURL(/\/$/);

      // 4d: ?next=https://evil.com is ignored on login (lands on same-origin /home)
      await page.goto("/login?next=https://evil.com", {
        waitUntil: "networkidle",
      });
      await page.locator("#login-email").fill("ramesh.farmer@example.com");
      await page.locator("#login-password").fill("KisanPass123!");
      await page.getByTestId("auth-login-submit").click();
      await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

      // 4g: Delete account clears session and local data
      await page.getByTestId("header-settings-trigger").click();
      await page.getByTestId("settings-delete-account-btn").click();
      await page.getByTestId("delete-account-confirm-input").fill("DELETE");
      await page.getByTestId("delete-account-confirm-submit").click();
      await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

      // Visiting /home after account delete redirects to /login
      await page.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/login\?next=%2Fhome/);

      // 4e: Fresh user clicks Features card "Season planner" -> /signup?next=/planner -> signup + onboarding -> /planner
      await page.goto("/", { waitUntil: "networkidle" });
      await switchLandingLocale(page, "en");
      await page.getByTestId("feature-card-planner").click();
      await expect(page).toHaveURL(/\/signup\?next=%2Fplanner/);
      await page.locator("#signup-name").fill("Sita Verma");
      await page.locator("#signup-email").fill("sita.verma@example.com");
      await page.locator("#signup-password").fill("KisanPass123!");
      await page.locator("#signup-consent").check();
      await page.getByTestId("auth-signup-submit").click();

      await expect(page).toHaveURL(/\/start\?next=%2Fplanner/, {
        timeout: 15_000,
      });
      await completeOnboarding(page);
      await expect(page).toHaveURL(/\/planner/, { timeout: 15_000 });
    });
  });
}
