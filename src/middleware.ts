import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { CONSENT_COOKIE } from "@/lib/auth/cookies";
import { resolveAuthProviderKind } from "@/lib/auth/profile-helpers";
import { sanitizeRedirect } from "@/lib/auth/redirect";

const PROTECTED_APP_PREFIXES = [
  "/start",
  "/home",
  "/prices",
  "/profit",
  "/planner",
  "/diary",
  "/advice",
  "/disease",
  "/warehouse",
  "/weather",
  "/chat",
];

function isProtectedAppRoute(pathname: string): boolean {
  return PROTECTED_APP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isAuthEntryRoute(pathname: string): boolean {
  return pathname === "/login" || pathname === "/signup";
}

function redirectToLogin(request: NextRequest, pathname: string, search: string) {
  const loginUrl = new URL("/login", request.url);
  const nextDest = sanitizeRedirect(`${pathname}${search}`, "/home");
  loginUrl.searchParams.set("next", nextDest);
  return NextResponse.redirect(loginUrl);
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const allowGuest =
    (process.env.NEXT_PUBLIC_ALLOW_GUEST ?? "true").trim() === "true";
  const hasGuestCookie = request.cookies.get("fd-guest")?.value === "1";
  const onboarded = request.cookies.get("fd-onboarded")?.value === "1";
  const authFallback = onboarded ? "/home" : "/start";

  let response = NextResponse.next({ request });

  if (!supabaseUrl || !supabaseAnonKey) {
    const hasDemoAuth = request.cookies.get("fd-demo-auth")?.value === "1";

    if (hasDemoAuth && isAuthEntryRoute(pathname)) {
      const target = sanitizeRedirect(
        request.nextUrl.searchParams.get("next"),
        authFallback
      );
      return NextResponse.redirect(new URL(target, request.url));
    }

    if (!hasDemoAuth && isProtectedAppRoute(pathname)) {
      if (allowGuest && hasGuestCookie) {
        response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        response.headers.set("Pragma", "no-cache");
        return response;
      }
      return redirectToLogin(request, pathname, search);
    }

    if (isProtectedAppRoute(pathname)) {
      response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
      response.headers.set("Pragma", "no-cache");
    }

    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && isAuthEntryRoute(pathname)) {
    const target = sanitizeRedirect(
      request.nextUrl.searchParams.get("next"),
      authFallback
    );
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (!user && isProtectedAppRoute(pathname)) {
    if (allowGuest && hasGuestCookie) {
      response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
      response.headers.set("Pragma", "no-cache");
      return response;
    }
    return redirectToLogin(request, pathname, search);
  }

  // Enforce consent_at before entering app routes (blocks Google users without consent)
  if (user && isProtectedAppRoute(pathname)) {
    const hasConsentCookie = request.cookies.get(CONSENT_COOKIE)?.value === "1";
    if (!hasConsentCookie) {
      const provider = resolveAuthProviderKind(user);
      const hasEmailConsentMeta =
        provider === "email" &&
        typeof user.user_metadata?.dpdp_consent_at === "string";

      if (!hasEmailConsentMeta) {
        const { data: profile, error: profileErr } = await supabase
          .from("profiles")
          .select("consent_at")
          .eq("id", user.id)
          .maybeSingle();

        if (!profileErr && !profile?.consent_at) {
          const consentUrl = new URL("/auth/consent", request.url);
          const nextDest = sanitizeRedirect(`${pathname}${search}`, "/home");
          consentUrl.searchParams.set("next", nextDest);
          return NextResponse.redirect(consentUrl);
        }

        if (profile?.consent_at) {
          response.cookies.set(CONSENT_COOKIE, "1", {
            path: "/",
            maxAge: 60 * 60 * 24 * 30,
            httpOnly: true,
            sameSite: "lax",
          });
        }
      }
    }
  }

  if (isProtectedAppRoute(pathname)) {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    response.headers.set("Pragma", "no-cache");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|sw\\.js|manifest\\.webmanifest|api/|.*\\.(?:svg|png|jpg|jpeg|webp|ico|txt|xml)$).*)",
  ],
};
