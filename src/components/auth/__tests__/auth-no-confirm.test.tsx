// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/components/auth/login-form";
import { SignupForm } from "@/components/auth/signup-form";
import { I18nProvider } from "@/i18n/i18n-context";
import { useAppStore } from "@/stores/app-store";

const mockSignUp = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockRefresh = vi.fn();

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
}));

vi.mock("@/lib/auth/use-auth-session", () => ({
  useAuthSession: () => ({ status: "unauthenticated", user: null }),
}));

vi.mock("@/lib/auth/demo-session", () => ({
  enableGuestDemoCookie: vi.fn(),
  attemptDemoLogin: vi.fn(() => ({ ok: false })),
  isGoogleAuthEnabled: () => false,
  isGuestAllowed: () => false,
  isSupabaseConfiguredClient: () => true,
  setDemoSession: vi.fn(),
  setOnboardingCookie: vi.fn(),
}));

vi.mock("@/lib/auth/supabase-browser", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      resend: vi.fn(),
    },
  }),
}));

function setInputValue(el: HTMLInputElement, val: string) {
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  proto?.set?.call(el, val);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

async function submitSignupForm(
  container: HTMLElement,
  opts: { name?: string; email?: string; password?: string; consent?: boolean } = {}
) {
  const nameInput = container.querySelector('input[name="fullName"]') as HTMLInputElement;
  const emailInput = container.querySelector('input[name="email"]') as HTMLInputElement;
  const passwordInput = container.querySelector('input[name="password"]') as HTMLInputElement;
  const consentBox = container.querySelector('input[name="consent"]') as HTMLInputElement;
  const form = container.querySelector("form") as HTMLFormElement;

  await act(async () => {
    setInputValue(nameInput, opts.name ?? "Ramesh Patel");
    setInputValue(emailInput, opts.email ?? "ramesh@example.com");
    setInputValue(passwordInput, opts.password ?? "StrongPass!99");
    if ((opts.consent ?? true) !== consentBox.checked) {
      consentBox.click();
    }
  });

  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("Part A: Email/password signup & login without confirmation", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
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

    mockSignUp.mockReset();
    mockSignInWithPassword.mockReset();
    mockPush.mockReset();
    mockReplace.mockReset();
    mockRefresh.mockReset();

    window.history.replaceState(null, "", "/signup");
    document.cookie = "fd_locale=en; path=/";
    useAppStore.setState({ language: "en", onboardingCompleted: false });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("signUp returns session -> saves consent & fullName, goes straight to /home, no check-email screen", async () => {
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: "u1", identities: [{ id: "id1" }] },
        session: { access_token: "tok" },
      },
      error: null,
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await submitSignupForm(container);

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/auth/consent",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ consent: true, fullName: "Ramesh Patel" }),
      })
    );
    expect(container.textContent).not.toContain("Check your email");
    expect(mockPush).toHaveBeenCalledWith("/home");
  });

  it("retries consent save once on failure; redirects to /auth/consent if retry also fails", async () => {
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: "u1", identities: [{ id: "id1" }] },
        session: { access_token: "tok" },
      },
      error: null,
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("err", { status: 500 }))
      .mockResolvedValueOnce(new Response("err", { status: 500 }));

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await submitSignupForm(container);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith("/auth/consent?next=%2Fhome");
  });

  it("signUp returns user without session (and non-empty identities) -> fallback Check your email screen", async () => {
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: "u2", identities: [{ id: "id2" }] },
        session: null,
      },
      error: null,
    });

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await submitSignupForm(container);

    expect(container.textContent).toContain("Check your email");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("shows friendly message + Log in link when User already registered OR identities is []", async () => {
    mockSignUp
      .mockResolvedValueOnce({
        data: { user: null, session: null },
        error: { message: "User already registered" },
      })
      .mockResolvedValueOnce({
        data: { user: { id: "u3", identities: [] }, session: null },
        error: null,
      });

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });

    await submitSignupForm(container);
    expect(container.textContent).toContain(
      "This email may already have an account. Try logging in."
    );
    expect(
      container.querySelector('[data-testid="auth-existing-login-link"]')?.getAttribute("href")
    ).toBe("/login");

    // Empty identities[] case in Hindi
    document.cookie = "fd_locale=hi; path=/";
    await act(async () => {
      useAppStore.setState({ language: "hi" });
    });
    await submitSignupForm(container);
    expect(container.textContent).toContain(
      "इस ईमेल से खाता पहले से हो सकता है। लॉग इन करके देखें।"
    );
    expect(container.querySelector('[data-testid="auth-existing-login-link"]')).not.toBeNull();
    expect(container.textContent).not.toContain("अपना ईमेल जांचें");
  });

  it("login with email_not_confirmed shows exact EN/HI message without resend loop", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: "email_not_confirmed", message: "Email not confirmed", status: 400 },
    });

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(LoginForm)));
    });

    const submitLogin = async () => {
      const emailInput = container.querySelector('input[name="email"]') as HTMLInputElement;
      const passwordInput = container.querySelector('input[name="password"]') as HTMLInputElement;
      const form = container.querySelector("form") as HTMLFormElement;
      await act(async () => {
        setInputValue(emailInput, "ramesh@example.com");
        setInputValue(passwordInput, "StrongPass!99");
      });
      await act(async () => {
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        await Promise.resolve();
        await Promise.resolve();
      });
    };

    await submitLogin();
    expect(container.textContent).toContain(
      "This account is not activated yet. Please contact support or sign up again with another email."
    );
    expect(mockPush).not.toHaveBeenCalled();

    document.cookie = "fd_locale=hi; path=/";
    await act(async () => {
      useAppStore.setState({ language: "hi" });
    });
    await submitLogin();
    expect(container.textContent).toContain(
      "यह खाता अभी सक्रिय नहीं है। सपोर्ट से संपर्क करें या दूसरे ईमेल से दोबारा साइन अप करें।"
    );
  });

  it("blocks password shorter than 8 with inline error and zero network calls", async () => {
    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await submitSignupForm(container, { password: "short" });

    expect(container.textContent).toContain("Password must be at least 8 characters.");
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("ignores unsafe ?next= (//evil.com, https://evil.com) and redirects to /home", async () => {
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: "u1", identities: [{ id: "id1" }] },
        session: { access_token: "tok" },
      },
      error: null,
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );

    window.history.replaceState(null, "", "/signup?next=//evil.com");
    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await submitSignupForm(container);
    expect(mockPush).toHaveBeenLastCalledWith("/home");

    window.history.replaceState(null, "", "/signup?next=https://evil.com/phish");
    await submitSignupForm(container);
    expect(mockPush).toHaveBeenLastCalledWith("/home");
  });
});
