// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { SettingsMenu } from "@/components/shell/settings-menu";
import { I18nProvider } from "@/i18n/i18n-context";
import { db } from "@/lib/dexie";
import { middleware } from "@/middleware";
import { useAppStore } from "@/stores/app-store";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockSignOut = vi.fn();
const mockGetUser = vi.fn();
let authStateChangeCb: ((event: string, session: unknown) => void) | null = null;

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
    push: mockPush,
    replace: mockReplace,
    refresh: mockRefresh,
    prefetch: vi.fn(),
  }),
  usePathname: () => "/",
}));

vi.mock("@/lib/auth/supabase-browser", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      getUser: (...args: unknown[]) => mockGetUser(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        authStateChangeCb = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  }),
}));

describe("Part B: Log out / Exit demo in Settings menu", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.unstubAllEnvs();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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

    mockPush.mockReset();
    mockReplace.mockReset();
    mockRefresh.mockReset();
    mockSignOut.mockReset();
    mockGetUser.mockReset();
    authStateChangeCb = null;

    document.cookie = "fd_locale=en; path=/";
    document.cookie = "fd-guest=; path=/; max-age=0";
    document.cookie = "fd-demo-auth=; path=/; max-age=0";
    window.localStorage.clear();
    window.sessionStorage.clear();
    useAppStore.setState({ language: "en", onboardingCompleted: true });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("signed-in Supabase user: shows 'Log out' / 'लॉग आउट' at bottom, signs out once on double-click, clears sessionStorage (preserves Dexie), redirects to '/' and updates LandingNavbar", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-value");
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "sb-user-1",
          email: "kisan@example.com",
          app_metadata: { provider: "email" },
          user_metadata: { full_name: "Kisan Lal" },
        },
      },
    });
    mockSignOut.mockResolvedValue({ error: null });

    const seasonClearSpy = vi.spyOn(db.seasons, "clear");
    const expenseClearSpy = vi.spyOn(db.expenses, "clear");
    window.sessionStorage.setItem("chat-temp", "hello");

    const onOpenChange = vi.fn();
    await act(async () => {
      root.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(SettingsMenu, { open: true, onOpenChange }),
          React.createElement(LandingNavbar)
        )
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const logoutBtn = document.body.querySelector(
      '[data-testid="settings-logout-btn"]'
    ) as HTMLButtonElement;
    expect(logoutBtn).not.toBeNull();
    expect(logoutBtn.textContent).toContain("Log out");

    // Verify Hindi label fits cleanly too
    document.cookie = "fd_locale=hi; path=/";
    await act(async () => {
      useAppStore.setState({ language: "hi" });
    });
    expect(logoutBtn.textContent).toContain("लॉग आउट");

    // Verify LandingNavbar initially showed Open app while authenticated
    expect(container.querySelector('[data-testid="landing-open-app"]')).not.toBeNull();

    // Double-click triggers only ONE signOut
    await act(async () => {
      logoutBtn.click();
      logoutBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("chat-temp")).toBeNull();
    expect(seasonClearSpy).not.toHaveBeenCalled();
    expect(expenseClearSpy).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mockReplace).toHaveBeenCalledWith("/");
    expect(mockRefresh).toHaveBeenCalled();

    // Multi-tab SIGNED_OUT listener moves auth to anonymous -> LandingNavbar shows Log in / Sign up
    await act(async () => {
      authStateChangeCb?.("SIGNED_OUT", null);
    });
    expect(container.querySelector('[data-testid="landing-login"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="landing-signup"]')).not.toBeNull();
  });

  it("guest/demo mode: shows 'Exit demo' / 'डेमो से बाहर निकलें', clears flags/storage, redirects '/', NEVER calls Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-value");
    mockGetUser.mockResolvedValue({ data: { user: null } });
    document.cookie = "fd-guest=1; path=/";

    const onOpenChange = vi.fn();
    await act(async () => {
      root.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(SettingsMenu, { open: true, onOpenChange })
        )
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const exitBtn = document.body.querySelector(
      '[data-testid="settings-logout-btn"]'
    ) as HTMLButtonElement;
    expect(exitBtn).not.toBeNull();
    expect(exitBtn.textContent).toContain("Exit demo");

    document.cookie = "fd_locale=hi; path=/";
    await act(async () => {
      useAppStore.setState({ language: "hi" });
    });
    expect(exitBtn.textContent).toContain("डेमो से बाहर निकलें");

    await act(async () => {
      exitBtn.click();
      await Promise.resolve();
    });

    expect(mockSignOut).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain("fd-guest=1");
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("signOut network failure: still clears local state, redirects '/', and sets local-logout toast flag", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-value");
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "sb-user-2",
          email: "kisan2@example.com",
          app_metadata: { provider: "email" },
          user_metadata: { full_name: "Sita Devi" },
        },
      },
    });
    mockSignOut.mockRejectedValueOnce(new Error("Failed to fetch"));

    const onOpenChange = vi.fn();
    await act(async () => {
      root.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(SettingsMenu, { open: true, onOpenChange })
        )
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const logoutBtn = document.body.querySelector(
      '[data-testid="settings-logout-btn"]'
    ) as HTMLButtonElement;
    await act(async () => {
      logoutBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("fd-logout-toast")).toBe("1");
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("after logout, middleware redirects /home to /login?next=%2Fhome and sets no-store on protected routes", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    const unauthReq = new NextRequest("http://localhost:3045/home");
    const unauthRes = await middleware(unauthReq);
    expect(unauthRes.status).toBe(307);
    expect(unauthRes.headers.get("location")).toBe("http://localhost:3045/login?next=%2Fhome");

    const guestReq = new NextRequest("http://localhost:3045/home", {
      headers: { cookie: "fd-guest=1" },
    });
    const guestRes = await middleware(guestReq);
    expect(guestRes.status).toBe(200);
    expect(guestRes.headers.get("cache-control")).toContain("no-store");
  });
});
