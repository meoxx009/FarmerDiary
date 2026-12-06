import { NextResponse, type NextRequest } from "next/server";
import { CONSENT_COOKIE } from "@/lib/auth/cookies";
import {
  extractSafeProfileName,
  resolveAuthProviderKind,
} from "@/lib/auth/profile-helpers";
import { sanitizeRedirect } from "@/lib/auth/redirect";
import {
  createSupabaseServerClient,
  isSupabaseConfiguredServer,
} from "@/lib/auth/supabase-server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextRaw = searchParams.get("next");
  const errorCode = searchParams.get("error");
  const errorDesc = searchParams.get("error_description");

  const target = sanitizeRedirect(nextRaw, "/home");

  if (errorCode || errorDesc || !code) {
    if (nextRaw === "/reset-password") {
      return NextResponse.redirect(`${origin}/reset-password?error=expired`);
    }
    const loginErr =
      errorCode === "access_denied" ? "google_cancelled" : "callback";
    return NextResponse.redirect(`${origin}/login?error=${loginErr}`);
  }

  if (!isSupabaseConfiguredServer()) {
    return NextResponse.redirect(`${origin}${target}`);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?error=callback`);
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    if (nextRaw === "/reset-password") {
      return NextResponse.redirect(`${origin}/reset-password?error=expired`);
    }
    return NextResponse.redirect(`${origin}/login?error=callback`);
  }

  if (nextRaw === "/reset-password") {
    return NextResponse.redirect(`${origin}/reset-password`);
  }

  const user = data.user;
  const provider = resolveAuthProviderKind(user);
  const safeName = extractSafeProfileName(
    user.user_metadata as Record<string, unknown> | undefined
  );

  // Check existing profile row (RLS scopes to auth.uid())
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, consent_at")
    .eq("id", user.id)
    .maybeSingle();

  const existingFullName =
    typeof profile?.full_name === "string" ? profile.full_name.trim() : "";
  const existingConsentAt =
    typeof profile?.consent_at === "string" ? profile.consent_at : null;

  // For email/password signups that already agreed on /signup, carry consent timestamp cleanly
  const emailSignupConsentAt =
    provider === "email" &&
    typeof user.user_metadata?.dpdp_consent_at === "string"
      ? user.user_metadata.dpdp_consent_at
      : null;

  const effectiveConsentAt = existingConsentAt ?? emailSignupConsentAt;
  const needsNamePrefill = !existingFullName && Boolean(safeName);
  const needsProfileUpsert =
    !profile ||
    needsNamePrefill ||
    (!existingConsentAt && Boolean(emailSignupConsentAt));

  if (needsProfileUpsert) {
    // Store ONLY safe profile fields (id, full_name if empty, consent_at) — never avatar URL or extra Google data
    await supabase.from("profiles").upsert(
      {
        id: user.id,
        ...(needsNamePrefill ? { full_name: safeName } : {}),
        ...(!existingConsentAt && emailSignupConsentAt
          ? { consent_at: emailSignupConsentAt }
          : {}),
      },
      { onConflict: "id" }
    );
  }

  if (!effectiveConsentAt) {
    const consentUrl = new URL("/auth/consent", origin);
    consentUrl.searchParams.set("next", target);
    const res = NextResponse.redirect(consentUrl);
    res.cookies.set(CONSENT_COOKIE, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
    });
    return res;
  }

  const res = NextResponse.redirect(`${origin}${target}`);
  res.cookies.set(CONSENT_COOKIE, "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    httpOnly: true,
    sameSite: "lax",
  });
  return res;
}
