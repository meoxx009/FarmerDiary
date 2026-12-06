import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_COOKIE } from "../cookies";
import { isGoogleAuthEnabled } from "../demo-session";
import {
  extractSafeProfileName,
  resolveAuthProviderKind,
} from "../profile-helpers";
import { sanitizeRedirect } from "../redirect";

const mockExchangeCodeForSession = vi.fn();
const mockGetUser = vi.fn();
const mockProfileSelectSingle = vi.fn();
const mockProfileUpsert = vi.fn();

const mockSupabaseClient = {
  auth: {
    exchangeCodeForSession: mockExchangeCodeForSession,
    getUser: mockGetUser,
  },
  from: vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: mockProfileSelectSingle,
      })),
    })),
    upsert: mockProfileUpsert,
  })),
};

vi.mock("@/lib/auth/supabase-server", () => ({
  isSupabaseConfiguredServer: () =>
    Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
    ),
  createSupabaseServerClient: vi.fn(async () => mockSupabaseClient),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => mockSupabaseClient),
}));

import { POST as consentPost } from "@/app/api/auth/consent/route";
import { GET as callbackGet } from "@/app/auth/callback/route";
import { middleware } from "@/middleware";

describe("Google OAuth integration & consent gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-value");
    mockProfileUpsert.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("enables Google button only when NEXT_PUBLIC_GOOGLE_AUTH==='true' AND Supabase keys exist", () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_AUTH", "true");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    expect(isGoogleAuthEnabled()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-value");
    expect(isGoogleAuthEnabled()).toBe(true);

    vi.stubEnv("NEXT_PUBLIC_GOOGLE_AUTH", "false");
    expect(isGoogleAuthEnabled()).toBe(false);
  });

  it("extracts only safe display name without avatar_url or extra metadata", () => {
    expect(
      extractSafeProfileName({
        name: "Ramesh Kumar",
        avatar_url: "https://lh3.googleusercontent.com/secret",
        picture: "https://lh3.googleusercontent.com/pic",
      })
    ).toBe("Ramesh Kumar");
    expect(
      resolveAuthProviderKind({ app_metadata: { provider: "google" } })
    ).toBe("google");
    expect(sanitizeRedirect("/auth/consent")).toBe("/home");
  });

  it("new Google user: prefills full_name (no avatar) and redirects to /auth/consent preserving safe ?next=", async () => {
    mockExchangeCodeForSession.mockResolvedValue({
      data: {
        user: {
          id: "g-user-1",
          email: "ramesh@gmail.com",
          app_metadata: { provider: "google" },
          user_metadata: {
            name: "Ramesh Verma",
            avatar_url: "https://example.com/avatar.png",
            picture: "https://example.com/pic.png",
          },
        },
      },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { id: "g-user-1", full_name: null, consent_at: null },
      error: null,
    });

    const consoleLogSpy = vi.spyOn(console, "log");
    const req = new NextRequest(
      "http://localhost:3045/auth/callback?code=oauth-code&next=%2Fhome"
    );
    const res = await callbackGet(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3045/auth/consent?next=%2Fhome"
    );
    expect(mockProfileUpsert).toHaveBeenCalledWith(
      { id: "g-user-1", full_name: "Ramesh Verma" },
      { onConflict: "id" }
    );
    // Must never store avatar_url or extra Google fields
    const payload = mockProfileUpsert.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect("avatar_url" in payload).toBe(false);
    expect("picture" in payload).toBe(false);
    expect(consoleLogSpy).not.toHaveBeenCalled();
  });

  it("blocks Google user without consent_at from entering /home via middleware and unlocks after /api/auth/consent", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "g-user-1",
          app_metadata: { provider: "google" },
          user_metadata: { name: "Ramesh Verma" },
        },
      },
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: { consent_at: null },
      error: null,
    });

    const blockedReq = new NextRequest("http://localhost:3045/home");
    const blockedRes = await middleware(blockedReq);
    expect(blockedRes.status).toBe(307);
    expect(blockedRes.headers.get("location")).toBe(
      "http://localhost:3045/auth/consent?next=%2Fhome"
    );

    // Submitting consent saves consent_at and sets fd-consent cookie
    const consentReq = new NextRequest("http://localhost:3045/api/auth/consent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ consent: true }),
    });
    const consentRes = await consentPost(consentReq);
    expect(consentRes.status).toBe(200);
    expect(consentRes.cookies.get(CONSENT_COOKIE)?.value).toBe("1");
    expect(mockProfileUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ id: "g-user-1" }),
      { onConflict: "id" }
    );
  });

  it("returning Google user skips consent and lands directly on /home", async () => {
    mockExchangeCodeForSession.mockResolvedValue({
      data: {
        user: {
          id: "g-user-2",
          app_metadata: { provider: "google" },
          user_metadata: { full_name: "Sita Devi" },
        },
      },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: {
        id: "g-user-2",
        full_name: "Sita Devi",
        consent_at: "2026-12-06T10:00:00Z",
      },
      error: null,
    });

    const req = new NextRequest(
      "http://localhost:3045/auth/callback?code=oauth-code&next=%2Fhome"
    );
    const res = await callbackGet(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3045/home");
    expect(res.cookies.get(CONSENT_COOKIE)?.value).toBe("1");
  });

  it("cancel on Google screen redirects cleanly to /login?error=google_cancelled without raw error text", async () => {
    const req = new NextRequest(
      "http://localhost:3045/auth/callback?error=access_denied&error_description=User+denied+raw+token"
    );
    const res = await callbackGet(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3045/login?error=google_cancelled"
    );
  });

  it("logged-out access to /home redirects to /login?next=%2Fhome", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const req = new NextRequest("http://localhost:3045/home");
    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3045/login?next=%2Fhome"
    );
  });
});
