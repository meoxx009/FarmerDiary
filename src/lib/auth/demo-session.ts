"use client";

import {
  CONSENT_COOKIE,
  DEMO_AUTH_COOKIE,
  DEMO_UID_COOKIE,
  GUEST_MODE_COOKIE,
  ONBOARDED_COOKIE,
} from "./cookies";

export {
  CONSENT_COOKIE,
  DEMO_AUTH_COOKIE,
  DEMO_UID_COOKIE,
  GUEST_MODE_COOKIE,
  ONBOARDED_COOKIE,
};

export const DEMO_AUTH_STORAGE_KEY = "farmerdiary-demo-auth";
const DEMO_CRED_STORAGE_KEY = "farmerdiary-demo-cred";
const AUTH_CHANGE_EVENT = "fd-auth-change";

export interface DemoSession {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  consentAt: string;
  policyVersion: string;
  mode: "demo";
}

function notifyAuthChange() {
  if (
    typeof window !== "undefined" &&
    typeof window.dispatchEvent === "function" &&
    typeof Event === "function"
  ) {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

function setCookieFlag(name: string, value: string, maxAgeSeconds: number) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
}

function clearCookieFlag(name: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
}

export function isSupabaseConfiguredClient(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  );
}

export function isGoogleAuthEnabled(): boolean {
  return (
    isSupabaseConfiguredClient() &&
    process.env.NEXT_PUBLIC_GOOGLE_AUTH === "true"
  );
}

export function isGuestAllowed(): boolean {
  return (process.env.NEXT_PUBLIC_ALLOW_GUEST ?? "true").trim() === "true";
}

export function getDemoSession(): DemoSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoSession>;
    if (parsed && parsed.email && parsed.mode === "demo") {
      return {
        id: typeof parsed.id === "string" ? parsed.id : "demo-user",
        fullName:
          typeof parsed.fullName === "string" && parsed.fullName
            ? parsed.fullName
            : parsed.email.split("@")[0],
        email: parsed.email,
        createdAt:
          typeof parsed.createdAt === "string"
            ? parsed.createdAt
            : new Date().toISOString(),
        consentAt:
          typeof parsed.consentAt === "string"
            ? parsed.consentAt
            : new Date().toISOString(),
        policyVersion:
          typeof parsed.policyVersion === "string"
            ? parsed.policyVersion
            : "2026-draft-1",
        mode: "demo",
      };
    }
    return null;
  } catch {
    return null;
  }
}

function demoDigest(email: string, password: string): string {
  const input = `${email.trim().toLowerCase()}::${password}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function setDemoSession(input: {
  fullName: string;
  email: string;
  password?: string;
  consentAt: string;
  policyVersion: string;
}): DemoSession {
  const session: DemoSession = {
    id: `demo-${Date.now()}`,
    fullName: input.fullName.trim(),
    email: input.email.trim().toLowerCase(),
    createdAt: new Date().toISOString(),
    consentAt: input.consentAt,
    policyVersion: input.policyVersion,
    mode: "demo",
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(DEMO_AUTH_STORAGE_KEY, JSON.stringify(session));
    if (input.password) {
      window.localStorage.setItem(
        DEMO_CRED_STORAGE_KEY,
        JSON.stringify({
          email: session.email,
          fullName: session.fullName,
          digest: demoDigest(session.email, input.password),
        })
      );
    }
    setCookieFlag(DEMO_AUTH_COOKIE, "1", 60 * 60 * 24 * 7);
    setCookieFlag(DEMO_UID_COOKIE, session.id, 60 * 60 * 24 * 7);
    clearCookieFlag(GUEST_MODE_COOKIE);
    notifyAuthChange();
  }
  return session;
}

export function attemptDemoLogin(
  email: string,
  password: string
): { ok: true; session: DemoSession } | { ok: false } {
  const cleanEmail = email.trim().toLowerCase();
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(DEMO_CRED_STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as {
          email?: string;
          fullName?: string;
          digest?: string;
        };
        if (stored.email && stored.digest) {
          if (
            stored.email !== cleanEmail ||
            stored.digest !== demoDigest(cleanEmail, password)
          ) {
            return { ok: false };
          }
          return {
            ok: true,
            session: setDemoSession({
              fullName: stored.fullName || cleanEmail.split("@")[0],
              email: cleanEmail,
              consentAt: new Date().toISOString(),
              policyVersion: "2026-draft-1",
            }),
          };
        }
      }
    } catch {
      // Fallback below
    }
  }

  // No registered demo account yet: require >= 8 chars so short test passwords trigger generic error
  if (password.length < 8) {
    return { ok: false };
  }

  return {
    ok: true,
    session: setDemoSession({
      fullName: cleanEmail.split("@")[0],
      email: cleanEmail,
      password,
      consentAt: new Date().toISOString(),
      policyVersion: "2026-draft-1",
    }),
  };
}

export function updateDemoPassword(newPassword: string) {
  if (typeof window === "undefined") return;
  const session = getDemoSession();
  let email = session?.email ?? "farmer@example.com";
  let fullName = session?.fullName ?? "Farmer";
  try {
    const raw = window.localStorage.getItem(DEMO_CRED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { email?: string; fullName?: string };
      if (parsed.email) email = parsed.email;
      if (parsed.fullName) fullName = parsed.fullName;
    }
  } catch {
    // Ignore
  }
  window.localStorage.setItem(
    DEMO_CRED_STORAGE_KEY,
    JSON.stringify({
      email,
      fullName,
      digest: demoDigest(email, newPassword),
    })
  );
}

export function enableGuestDemoCookie() {
  clearCookieFlag(DEMO_AUTH_COOKIE);
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
    setCookieFlag(GUEST_MODE_COOKIE, "1", 60 * 60 * 24 * 7);
    notifyAuthChange();
  }
}

export function setOnboardingCookie(completed: boolean) {
  if (completed) {
    setCookieFlag(ONBOARDED_COOKIE, "1", 60 * 60 * 24 * 365);
  } else {
    clearCookieFlag(ONBOARDED_COOKIE);
  }
}

export function clearLocalAuthCookiesAndDemo(clearCred = false) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
      if (clearCred) {
        window.localStorage.removeItem(DEMO_CRED_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
    clearCookieFlag(DEMO_AUTH_COOKIE);
    clearCookieFlag(DEMO_UID_COOKIE);
    clearCookieFlag(GUEST_MODE_COOKIE);
    clearCookieFlag(CONSENT_COOKIE);
    notifyAuthChange();
  }
}

export function subscribeDemoAuthChange(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener("storage", handler);
  window.addEventListener(AUTH_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(AUTH_CHANGE_EVENT, handler);
  };
}
