// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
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
  usePathname: () => "/chat",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/auth/use-auth-session", () => ({
  useAuthSession: () => ({
    status: "authenticated",
    user: { id: "test-user-1", email: "farmer@example.com", fullName: "Kisan" },
  }),
}));

async function flushEffects(ms = 40): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

describe("ChatWorkspace request lifecycle & stale-response guard", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      true;
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    Element.prototype.scrollIntoView = vi.fn();

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    useAppStore.setState({
      language: "en",
      state: "mp",
      district: "bhopal",
      crop: "wheat",
      demoMode: true,
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  function renderChat() {
    return act(async () => {
      root.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(ChatWorkspace)
        )
      );
    });
  }

  async function submitText(text: string) {
    const input = container.querySelector(
      '[data-testid="chat-input"]'
    ) as HTMLInputElement;
    expect(input).toBeTruthy();

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set;
      setter?.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const form = input.closest("form");
    expect(form).toBeTruthy();

    await act(async () => {
      form!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });
  }

  it("sends each submitted message cleanly with cache:no-store, prevents delayed slow answers from overwriting newer messages, and shows error/retry on failure", async () => {
    let resolveSlowFirst: ((res: Response) => void) | null = null;
    const payloads: Array<{ message: string; cache?: RequestCache }> = [];

    vi.spyOn(globalThis, "fetch").mockImplementation((url, init) => {
      if (String(url).includes("/api/health")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ok: true,
              sources: { chatAssistant: { status: "basic_mode" } },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );
      }
      const body = JSON.parse(String(init?.body)) as { message: string };
      payloads.push({ message: body.message, cache: init?.cache });

      if (body.message === "Namaste") {
        return new Promise<Response>((resolve) => {
          resolveSlowFirst = resolve;
        });
      }

      if (body.message === "Trigger Error") {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: false, code: "AI_ERROR" }), {
            status: 500,
          })
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            ok: true,
            mode: "basic",
            reply: "General guidance (Crop rotation): alternating cereals with pulses helps nitrogen balance.",
            cards: [],
            sourceSummary: null,
            includeAdviceDisclaimer: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    });

    await renderChat();
    await flushEffects(30);

    // 1. Send slow first message
    await submitText("Namaste");
    await flushEffects(20);

    // 2. Immediately send second question while first is still pending
    await submitText("What is crop rotation?");
    await flushEffects(40);

    // 3. Resolve slow first request late -> must NOT overwrite or insert stale Namaste reply
    await act(async () => {
      resolveSlowFirst?.(
        new Response(
          JSON.stringify({
            ok: true,
            mode: "basic",
            reply: "STALE_NAMASTE_RESPONSE",
            cards: [],
            sourceSummary: null,
            includeAdviceDisclaimer: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    });
    await flushEffects(30);

    expect(payloads[0]).toEqual({ message: "Namaste", cache: "no-store" });
    expect(payloads[1]).toEqual({
      message: "What is crop rotation?",
      cache: "no-store",
    });

    const assistantTexts = Array.from(
      container.querySelectorAll('[data-testid="chat-assistant-msg"]')
    ).map((el) => el.textContent ?? "");
    expect(assistantTexts.some((t) => t.includes("Crop rotation"))).toBe(true);
    expect(assistantTexts.some((t) => t.includes("STALE_NAMASTE_RESPONSE"))).toBe(
      false
    );

    // 4. Error state renders Retry + muted errorCode and resends last user message cleanly
    await submitText("Trigger Error");
    await flushEffects(40);
    expect(container.textContent).toContain("Retry");
    expect(container.querySelector('[data-testid="error-code-label"]')).toBeTruthy();

    // Tapping Retry resends "Trigger Error" cleanly
    const retryBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Retry")
    );
    expect(retryBtn).toBeTruthy();
    await act(async () => {
      retryBtn!.click();
    });
    await flushEffects(30);
    expect(payloads[payloads.length - 1]?.message).toBe("Trigger Error");
  });

  it("excludes welcome/error uiOnly items from sent history, sends {lastCrop, state, district}, and allows tapping follow-up chips", async () => {
    const sentBodies: Array<{
      message: string;
      history?: Array<{ role: string; text: string }>;
      context: { state: string; district: string; crop: string; lastCrop?: string };
    }> = [];

    vi.spyOn(globalThis, "fetch").mockImplementation((url, init) => {
      if (String(url).includes("/api/health")) {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true, sources: { chatAssistant: { status: "configured" } } }), {
            status: 200,
          })
        );
      }
      const body = JSON.parse(String(init?.body)) as (typeof sentBodies)[number];
      sentBodies.push(body);
      return Promise.resolve(
        new Response(
          JSON.stringify({
            ok: true,
            mode: "gemini",
            reply: "Tamatar rate Bhopal me ₹1,850/qtl (Demo data).",
            cards: [],
            sourceSummary: "Source: Agmarknet · Updated today",
            includeAdviceDisclaimer: true,
            resolvedCrop: "tomato",
            suggestions: ["Tomato kahan bechu?"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    });

    await renderChat();
    await flushEffects(30);
    await submitText("tamatar ka bhav batao");
    await flushEffects(40);

    expect(sentBodies[0].history).toEqual([]);
    expect(sentBodies[0].context.state).toBe("mp");
    expect(sentBodies[0].context.district).toBe("bhopal");

    // Tap rendered follow-up suggestion chip -> sends it with lastCrop === "tomato"
    const chip = Array.from(
      container.querySelectorAll('[data-testid="chat-followup-chips"] button')
    )[0] as HTMLButtonElement | undefined;
    expect(chip?.textContent).toContain("Tomato kahan bechu?");
    await act(async () => {
      chip!.click();
    });
    await flushEffects(40);

    expect(sentBodies[1].message).toBe("Tomato kahan bechu?");
    expect(sentBodies[1].context.lastCrop).toBe("tomato");
    expect(sentBodies[1].history?.[0]?.role).toBe("user");
    expect(sentBodies[1].history?.every((h) => !h.text.includes("Ask about daily mandi rates"))).toBe(true);
  });
});
