import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  _resetRateLimitsForTest,
  checkUserRateLimit,
  requireApiSession,
} from "../api-guard";
import {
  resolvePostAuthDestination,
  resolvePostSignupDestination,
  sanitizeRedirect,
} from "../redirect";
import {
  deleteAccountSchema,
  evaluatePasswordStrength,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "../schemas";

describe("sanitizeRedirect", () => {
  it("allows safe same-origin relative routes with query strings and hashes", () => {
    expect(sanitizeRedirect("/prices")).toBe("/prices");
    expect(sanitizeRedirect("/profit?crop=wheat&qty=10")).toBe(
      "/profit?crop=wheat&qty=10"
    );
    expect(sanitizeRedirect("/planner#risk")).toBe("/planner#risk");
  });

  it("blocks external URLs, protocol-relative URLs, backslashes, and schemes", () => {
    expect(sanitizeRedirect("https://evil.com")).toBe("/home");
    expect(sanitizeRedirect("http://evil.com/prices")).toBe("/home");
    expect(sanitizeRedirect("//evil.com")).toBe("/home");
    expect(sanitizeRedirect("/\\evil.com")).toBe("/home");
    expect(sanitizeRedirect("/%2f/evil.com")).toBe("/home");
    expect(sanitizeRedirect("javascript:alert(1)")).toBe("/home");
    expect(sanitizeRedirect("data:text/html,hi")).toBe("/home");
    expect(sanitizeRedirect("/home\nLocation: https://evil.com")).toBe("/home");
  });

  it("blocks redirect loops back to auth endpoints and handles empty inputs", () => {
    expect(sanitizeRedirect("/login")).toBe("/home");
    expect(sanitizeRedirect("/signup?next=/home")).toBe("/home");
    expect(sanitizeRedirect("/auth/callback")).toBe("/home");
    expect(sanitizeRedirect(null, "/start")).toBe("/start");
    expect(sanitizeRedirect("", "/start")).toBe("/start");
  });

  it("resolves default post-auth destination from onboarding state", () => {
    expect(
      resolvePostAuthDestination({ nextParam: null, onboardingCompleted: false })
    ).toBe("/start");
    expect(
      resolvePostAuthDestination({ nextParam: null, onboardingCompleted: true })
    ).toBe("/home");
    expect(
      resolvePostAuthDestination({
        nextParam: "https://evil.com",
        onboardingCompleted: false,
      })
    ).toBe("/start");
    expect(
      resolvePostAuthDestination({
        nextParam: "/prices",
        onboardingCompleted: false,
      })
    ).toBe("/prices");
  });

  it("routes first-time signups through /start while preserving safe ?next=", () => {
    expect(
      resolvePostSignupDestination({ nextParam: null, onboardingCompleted: false })
    ).toBe("/start");
    expect(
      resolvePostSignupDestination({
        nextParam: "/planner",
        onboardingCompleted: false,
      })
    ).toBe("/start?next=%2Fplanner");
    expect(
      resolvePostSignupDestination({
        nextParam: "https://evil.com",
        onboardingCompleted: false,
      })
    ).toBe("/start");
    expect(
      resolvePostSignupDestination({
        nextParam: "/planner",
        onboardingCompleted: true,
      })
    ).toBe("/planner");
  });
});

describe("API session guard & per-user rate limit", () => {
  beforeEach(() => {
    _resetRateLimitsForTest();
    vi.unstubAllEnvs();
  });

  it("returns 401 when request has no session cookie", async () => {
    const req = new NextRequest("http://localhost:3045/api/chat", {
      method: "POST",
    });
    const res = await requireApiSession(req, "chat", 5);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.response.status).toBe(401);
    }
  });

  it("rejects guest cookie when NEXT_PUBLIC_ALLOW_GUEST=false", async () => {
    vi.stubEnv("NEXT_PUBLIC_ALLOW_GUEST", "false");
    const req = new NextRequest("http://localhost:3045/api/chat", {
      method: "POST",
      headers: { cookie: "fd-guest=1" },
    });
    const res = await requireApiSession(req, "chat", 5);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.response.status).toBe(401);
    }
  });

  it("allows demo-authenticated requests and isolates rate limits per user", async () => {
    const reqA = new NextRequest("http://localhost:3045/api/chat", {
      method: "POST",
      headers: { cookie: "fd-demo-auth=1; fd-demo-uid=user-a" },
    });
    const reqB = new NextRequest("http://localhost:3045/api/chat", {
      method: "POST",
      headers: { cookie: "fd-demo-auth=1; fd-demo-uid=user-b" },
    });

    expect((await requireApiSession(reqA, "chat", 2)).ok).toBe(true);
    expect((await requireApiSession(reqA, "chat", 2)).ok).toBe(true);
    const limitedA = await requireApiSession(reqA, "chat", 2);
    expect(limitedA.ok).toBe(false);
    if (!limitedA.ok) {
      expect(limitedA.response.status).toBe(429);
      expect(limitedA.response.headers.get("Retry-After")).toBeTruthy();
    }

    // Separate user B has an independent quota
    expect((await requireApiSession(reqB, "chat", 2)).ok).toBe(true);
    expect(checkUserRateLimit("geo:u1", 1, 60_000, 1000).allowed).toBe(true);
    expect(checkUserRateLimit("geo:u1", 1, 60_000, 1001).allowed).toBe(false);
  });
});

describe("auth Zod schemas & password strength", () => {
  it("validates signup inputs including min-8 password and required DPDP consent", () => {
    const valid = signupSchema.safeParse({
      fullName: "Ramesh Kumar",
      email: "ramesh@example.com",
      password: "Password123!",
      consent: true,
    });
    expect(valid.success).toBe(true);

    const noConsent = signupSchema.safeParse({
      fullName: "Ramesh Kumar",
      email: "ramesh@example.com",
      password: "Password123!",
      consent: false,
    });
    expect(noConsent.success).toBe(false);

    const shortPw = signupSchema.safeParse({
      fullName: "Ramesh Kumar",
      email: "ramesh@example.com",
      password: "short",
      consent: true,
    });
    expect(shortPw.success).toBe(false);
  });

  it("validates login, forgot-password, reset-password, and DELETE confirmation", () => {
    expect(
      loginSchema.safeParse({
        email: "farmer@example.com",
        password: "secret",
      }).success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "not-an-email", password: "secret" })
        .success
    ).toBe(false);

    expect(
      forgotPasswordSchema.safeParse({ email: "farmer@example.com" }).success
    ).toBe(true);
    expect(
      forgotPasswordSchema.safeParse({ email: "bad" }).success
    ).toBe(false);

    expect(
      resetPasswordSchema.safeParse({
        password: "NewPassword1!",
        confirmPassword: "NewPassword1!",
      }).success
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        password: "NewPassword1!",
        confirmPassword: "DifferentPassword1!",
      }).success
    ).toBe(false);

    expect(
      deleteAccountSchema.safeParse({ confirmation: "DELETE" }).success
    ).toBe(true);
    expect(
      deleteAccountSchema.safeParse({ confirmation: "delete" }).success
    ).toBe(false);
  });

  it("scores password strength across weak, fair, good, and strong tiers", () => {
    expect(evaluatePasswordStrength("").score).toBe(0);
    expect(evaluatePasswordStrength("abc").level).toBe("weak");
    expect(evaluatePasswordStrength("abcdefgh").level).toBe("weak");
    expect(evaluatePasswordStrength("Abcdefgh").level).toBe("fair");
    expect(evaluatePasswordStrength("Abcdefg1").level).toBe("good");
    expect(evaluatePasswordStrength("Abcdefghijk1!").level).toBe("strong");
  });
});
