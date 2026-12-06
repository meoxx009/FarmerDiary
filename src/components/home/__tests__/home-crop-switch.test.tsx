// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeDashboard } from "@/components/home/home-dashboard";
import { I18nProvider } from "@/i18n/i18n-context";
import { useAppStore } from "@/stores/app-store";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/home",
  useSearchParams: () => new URLSearchParams(),
}));

async function flushEffects(ms = 40): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

describe("Home crop-switch & price sync", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      true;
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    useAppStore.setState({
      language: "en",
      state: "mp",
      district: "bhopal",
      geoLocation: null,
      crop: "wheat",
      demoMode: true,
      onboardingCompleted: true,
      locationSkipped: false,
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  function renderHome() {
    return act(async () => {
      root.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(HomeDashboard)
        )
      );
    });
  }

  it("syncs crop buttons, combobox label, price card, and decision card across Wheat, Paddy, Rice, Maize, and Bajra without ₹0 flash", async () => {
    await renderHome();
    await flushEffects(60);

    const targets: ReadonlyArray<{ id: string; label: string }> = [
      { id: "wheat", label: "Wheat" },
      { id: "paddy", label: "Paddy (Dhan)" },
      { id: "rice", label: "Rice" },
      { id: "maize", label: "Maize" },
      { id: "bajra", label: "Bajra (Pearl Millet)" },
    ];

    const seenPrices: string[] = [];

    for (const target of targets) {
      const chip = Array.from(container.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === target.label
      );
      expect(chip).toBeTruthy();

      await act(async () => {
        chip!.click();
      });
      await flushEffects(50);

      expect(useAppStore.getState().crop).toBe(target.id);
      const comboboxTrigger = container.querySelector(
        '[aria-label="Switch crop"]'
      );
      expect(comboboxTrigger?.textContent).toContain(target.label);

      const text = container.textContent ?? "";
      expect(text).toContain(`TODAY'S DECISION · ${target.label}`);
      expect(text).toContain(`${target.label} (`);
      expect(text).toContain("Demo data");
      expect(text).not.toContain("₹0 / qtl");
      expect(text).not.toContain("₹0–₹0");

      const modalMatch = text.match(/₹([\d,]+)\s*\/\s*qtl/);
      expect(modalMatch?.[1]).toBeTruthy();
      seenPrices.push(`${target.id}:${modalMatch?.[1]}`);
    }

    expect(new Set(seenPrices).size).toBe(targets.length);
  });

  it("prevents a delayed old crop response from overwriting the newest selected crop and sends crop+state+district params", async () => {
    useAppStore.setState({ demoMode: false, crop: "wheat" });

    const requestedUrls: string[] = [];
    let resolveSlowWheatLatest: ((res: Response) => void) | null = null;

    vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);

      if (url.includes("/api/prices") && url.includes("crop=wheat") && url.includes("type=latest")) {
        return new Promise<Response>((resolve) => {
          resolveSlowWheatLatest = resolve;
        });
      }

      if (url.includes("/api/prices") && url.includes("crop=paddy") && url.includes("type=latest")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ok: true,
              mode: "live",
              unitsConfirmed: true,
              record: {
                mandi: "bhopal",
                crop: "paddy",
                variety: "Common",
                date: "2026-12-06",
                min: 3100,
                max: 3350,
                modal: 3250,
                unit: "INR/quintal",
                source: "Agmarknet / data.gov.in",
                fetchedAt: "2026-12-06T09:30:00+05:30",
                demo: false,
              },
            }),
            { status: 200 }
          )
        );
      }

      if (url.includes("/api/prices") && url.includes("type=history")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ok: true,
              mode: "live",
              unitsConfirmed: true,
              series: {
                crop: "paddy",
                mandi: "bhopal",
                variety: "Common",
                unit: "INR/quintal",
                points: [],
                source: "Agmarknet / data.gov.in",
                fetchedAt: "2026-12-06T09:30:00+05:30",
                demo: false,
              },
            }),
            { status: 200 }
          )
        );
      }

      if (url.includes("/api/prices") && url.includes("type=all")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ok: true,
              mode: "live",
              unitsConfirmed: true,
              records: [],
            }),
            { status: 200 }
          )
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            daily: {
              time: ["2026-12-06", "2026-12-07", "2026-12-08"],
              temperature_2m_max: [29, 28, 29],
              temperature_2m_min: [18, 17, 16],
              precipitation_probability_max: [0, 0, 0],
              windspeed_10m_max: [7, 8, 6],
            },
          }),
          { status: 200 }
        )
      );
    });

    await renderHome();
    await flushEffects(20);

    // Loading state must be visible while slow wheat fetch is pending
    expect(container.textContent).not.toContain("₹3,250");

    // Switch quickly to Paddy before slow wheat response arrives
    const paddyChip = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Paddy (Dhan)"
    );
    expect(paddyChip).toBeTruthy();

    await act(async () => {
      paddyChip!.click();
    });
    await flushEffects(40);

    // Now resolve the delayed slow Wheat response afterwards
    await act(async () => {
      resolveSlowWheatLatest?.(
        new Response(
          JSON.stringify({
            ok: true,
            mode: "live",
            unitsConfirmed: true,
            record: {
              mandi: "bhopal",
              crop: "wheat",
              variety: "Lokwan",
              date: "2026-12-06",
              min: 2200,
              max: 2400,
              modal: 2300,
              unit: "INR/quintal",
              source: "Agmarknet / data.gov.in",
              fetchedAt: "2026-12-06T09:30:00+05:30",
              demo: false,
            },
          }),
          { status: 200 }
        )
      );
    });
    await flushEffects(40);

    const finalText = container.textContent ?? "";
    expect(finalText).toContain("TODAY'S DECISION · Paddy (Dhan)");
    expect(finalText).toContain("3,250");
    expect(finalText).not.toContain("2,300");

    const paddyLatestUrl = requestedUrls.find(
      (u) => u.includes("crop=paddy") && u.includes("type=latest")
    );
    expect(paddyLatestUrl).toContain("state=mp");
    expect(paddyLatestUrl).toContain("district=bhopal");
  });

  it("renders visible missing-location, empty/no-data + Retry, request-error + Retry, and full Hindi/English labels", async () => {
    // 1. Missing location -> Set location action, never silent Bhopal fallback
    useAppStore.setState({ state: "", district: "", language: "en" });
    await renderHome();
    await flushEffects(40);

    let text = container.textContent ?? "";
    expect(text).toContain("Set location");
    expect(text).not.toContain("Bhopal (Karond)");

    // 2. No matching data in live mode -> "Abhi data nahi mila" + Retry
    vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/prices")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ok: true,
              mode: "live",
              unitsConfirmed: true,
              record: null,
              records: [],
              series: null,
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }));
    });

    await act(async () => {
      useAppStore.setState({
        state: "mp",
        district: "bhopal",
        demoMode: false,
        crop: "wheat",
      });
    });
    await flushEffects(40);

    text = container.textContent ?? "";
    expect(text).toContain("Abhi data nahi mila");
    expect(text).toContain("Retry");

    // 3. Request error -> friendly error + Retry
    vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/prices")) {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: false }), { status: 500 })
        );
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 500 }));
    });

    await act(async () => {
      useAppStore.setState({ crop: "maize" });
    });
    await flushEffects(40);

    text = container.textContent ?? "";
    expect(text).toContain("Could not load dashboard data.");
    expect(text).toContain("Retry");

    // 4. Switch language to Hindi in demo mode -> Hindi crop names & labels intact
    vi.restoreAllMocks();
    await act(async () => {
      document.cookie = "fd_locale=hi; path=/";
      useAppStore.setState({
        language: "hi",
        demoMode: true,
        crop: "wheat",
        state: "mp",
        district: "bhopal",
      });
    });
    await flushEffects(60);

    text = container.textContent ?? "";
    expect(text).toContain("आज का निर्णय · गेहूँ");
    expect(text).toContain("नवीनतम दैनिक भाव");
    expect(text).toContain("धान");
    expect(text).toContain("चावल");
    expect(text).toContain("मक्का");
    expect(text).toContain("बाजरा");
  });
});
