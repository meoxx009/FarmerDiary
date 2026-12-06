// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignupForm } from "@/components/auth/signup-form";
import { I18nProvider } from "@/i18n/i18n-context";
import { useAppStore } from "@/stores/app-store";

const mockSignUp = vi.fn();
const mockResend = vi.fn();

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
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

vi.mock("@/lib/auth/use-auth-session", () => ({
  useAuthSession: () => ({ status: "unauthenticated", user: null }),
}));

vi.mock("@/lib/auth/demo-session", () => ({
  enableGuestDemoCookie: vi.fn(),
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
      resend: (...args: unknown[]) => mockResend(...args),
    },
  }),
}));

async function advanceTimersAndFlush(ms = 30000): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

async function enterCheckEmailScreen(container: HTMLElement): Promise<void> {
  const nameInput = container.querySelector(
    'input[name="fullName"]'
  ) as HTMLInputElement;
  const emailInput = container.querySelector(
    'input[name="email"]'
  ) as HTMLInputElement;
  const passwordInput = container.querySelector(
    'input[name="password"]'
  ) as HTMLInputElement;
  const consentBox = container.querySelector(
    'input[name="consent"]'
  ) as HTMLInputElement;
  const form = container.querySelector("form") as HTMLFormElement;

  const setInputValue = (el: HTMLInputElement, val: string) => {
    const proto = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    );
    proto?.set?.call(el, val);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  await act(async () => {
    setInputValue(nameInput, "Ramesh Patel");
    setInputValue(emailInput, "ramesh@example.com");
    setInputValue(passwordInput, "StrongPass!99");
    if (!consentBox.checked) consentBox.click();
  });

  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("Check your email resend behaviour", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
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

    mockSignUp.mockReset();
    mockResend.mockReset();
    mockSignUp.mockResolvedValue({ data: { session: null }, error: null });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    document.cookie = "fd_locale=en; path=/";
    useAppStore.setState({ language: "en" });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
  });

  it("renders spam hint under email and shows success only when resend returns no error", async () => {
    mockResend.mockResolvedValueOnce({ error: null });

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await enterCheckEmailScreen(container);

    expect(container.textContent).toContain("Check your email");
    expect(container.textContent).toContain("ramesh@example.com");
    expect(container.querySelector('[data-testid="auth-spam-hint"]')?.textContent).toBe(
      "Check Spam or Promotions too."
    );
    expect(container.textContent).not.toContain("Confirmation email sent again");

    const resendBtn = container.querySelector(
      '[data-testid="auth-resend-btn"]'
    ) as HTMLButtonElement;
    expect(resendBtn.disabled).toBe(true);
    expect(resendBtn.textContent).toContain("30s");

    await advanceTimersAndFlush(30000);
    expect(resendBtn.disabled).toBe(false);

    await act(async () => {
      resendBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockResend).toHaveBeenCalledWith({
      type: "signup",
      email: "ramesh@example.com",
    });
    expect(container.textContent).toContain("Confirmation email sent again.");
    expect(resendBtn.disabled).toBe(true);
    expect(resendBtn.textContent).toContain("30s");
  });

  it("shows EN rate-limit copy on status 429 and never shows success", async () => {
    mockResend.mockResolvedValueOnce({
      error: { status: 429, message: "RAW_INTERNAL_429_DETAILS" },
    });

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await enterCheckEmailScreen(container);
    await advanceTimersAndFlush(30000);

    const resendBtn = container.querySelector(
      '[data-testid="auth-resend-btn"]'
    ) as HTMLButtonElement;
    await act(async () => {
      resendBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain(
      "Too many emails right now. Please wait a few minutes and try again."
    );
    expect(container.textContent).not.toContain("Confirmation email sent again");
    expect(container.textContent).not.toContain("RAW_INTERNAL_429_DETAILS");
  });

  it("shows HI rate-limit copy on over_email_send_rate_limit and renders HI spam hint", async () => {
    document.cookie = "fd_locale=hi; path=/";
    useAppStore.setState({ language: "hi" });
    mockResend.mockResolvedValueOnce({
      error: { code: "over_email_send_rate_limit", message: "RAW_CODE_DETAILS" },
    });

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await enterCheckEmailScreen(container);

    expect(container.querySelector('[data-testid="auth-spam-hint"]')?.textContent).toBe(
      "स्पैम या प्रमोशन्स फ़ोल्डर भी देखें।"
    );

    await advanceTimersAndFlush(30000);
    const resendBtn = container.querySelector(
      '[data-testid="auth-resend-btn"]'
    ) as HTMLButtonElement;
    await act(async () => {
      resendBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain(
      "अभी बहुत ज़्यादा ईमेल हो गए हैं। कुछ मिनट बाद फिर कोशिश करें।"
    );
    expect(container.textContent).not.toContain("पुष्टि ईमेल दोबारा भेजा गया");
    expect(container.textContent).not.toContain("RAW_CODE_DETAILS");
  });

  it("shows generic friendly message on other errors or exceptions with no raw error text", async () => {
    mockResend
      .mockResolvedValueOnce({
        error: { status: 500, code: "smtp_failed", message: "SECRET_SMTP_HOST_FAIL" },
      })
      .mockRejectedValueOnce(new Error("RAW_THROWN_NETWORK_STACK"));

    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(SignupForm)));
    });
    await enterCheckEmailScreen(container);
    await advanceTimersAndFlush(30000);

    const resendBtn = container.querySelector(
      '[data-testid="auth-resend-btn"]'
    ) as HTMLButtonElement;

    await act(async () => {
      resendBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(container.textContent).toContain(
      "Could not resend confirmation email. Please try again."
    );
    expect(container.textContent).not.toContain("Confirmation email sent again");
    expect(container.textContent).not.toContain("SECRET_SMTP_HOST_FAIL");

    await act(async () => {
      resendBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(container.textContent).toContain(
      "Could not resend confirmation email. Please try again."
    );
    expect(container.textContent).not.toContain("Confirmation email sent again");
    expect(container.textContent).not.toContain("RAW_THROWN_NETWORK_STACK");
  });
});
