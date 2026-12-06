import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_AUTH_COOKIE,
  DEMO_UID_COOKIE,
  GUEST_MODE_COOKIE,
} from "./cookies";
import {
  createSupabaseServerClient,
  isSupabaseConfiguredServer,
} from "./supabase-server";

interface RateBucket {
  count: number;
  resetAt: number;
}

const DEFAULT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAP = new Map<string, RateBucket>();

export function isGuestAllowedServer(): boolean {
  return (process.env.NEXT_PUBLIC_ALLOW_GUEST ?? "true").trim() === "true";
}

export function _resetRateLimitsForTest() {
  RATE_LIMIT_MAP.clear();
}

export function checkUserRateLimit(
  rateKey: string,
  maxRequests = 30,
  windowMs = DEFAULT_WINDOW_MS,
  now = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const existing = RATE_LIMIT_MAP.get(rateKey);
  if (!existing || existing.resetAt <= now) {
    RATE_LIMIT_MAP.set(rateKey, {
      count: 1,
      resetAt: now + windowMs,
    });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000)
    );
    return { allowed: false, retryAfterSec };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "local-client";
}

export async function requireApiSession(
  request: NextRequest,
  bucket: string,
  maxRequests = 30,
  windowMs = DEFAULT_WINDOW_MS
): Promise<
  | { ok: true; userKey: string; isGuest: boolean; supabaseUserId?: string }
  | { ok: false; response: NextResponse }
> {
  const allowGuest = isGuestAllowedServer();
  const hasGuestCookie =
    allowGuest && request.cookies.get(GUEST_MODE_COOKIE)?.value === "1";
  const clientIp = getClientIp(request);

  let userKey: string | null = null;
  let supabaseUserId: string | undefined;
  let isGuest = false;

  if (isSupabaseConfiguredServer()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        userKey = `sb:${user.id}`;
        supabaseUserId = user.id;
      }
    }
    if (!userKey && hasGuestCookie) {
      userKey = `guest:${clientIp}`;
      isGuest = true;
    }
  } else {
    const hasDemoAuth = request.cookies.get(DEMO_AUTH_COOKIE)?.value === "1";
    if (hasDemoAuth) {
      const uid = request.cookies.get(DEMO_UID_COOKIE)?.value?.trim();
      userKey = uid ? `demo:${uid}` : `demo:${clientIp}`;
    } else if (hasGuestCookie) {
      userKey = `guest:${clientIp}`;
      isGuest = true;
    }
  }

  if (!userKey) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "unauthorized" },
        { status: 401 }
      ),
    };
  }

  const rate = checkUserRateLimit(`${bucket}:${userKey}`, maxRequests, windowMs);
  if (!rate.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "rate_limited" },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSec) },
        }
      ),
    };
  }

  return { ok: true, userKey, isGuest, supabaseUserId };
}
