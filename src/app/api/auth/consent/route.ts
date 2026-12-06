import { NextResponse } from "next/server";
import { z } from "zod";
import { CONSENT_COOKIE } from "@/lib/auth/cookies";
import { extractSafeProfileName } from "@/lib/auth/profile-helpers";
import {
  createSupabaseServerClient,
  isSupabaseConfiguredServer,
} from "@/lib/auth/supabase-server";

const ConsentBodySchema = z.object({
  consent: z.literal(true),
  fullName: z.string().trim().max(80).optional(),
});

export async function POST(request: Request) {
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = ConsentBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "consent_required" },
      { status: 400 }
    );
  }

  if (!isSupabaseConfiguredServer()) {
    return NextResponse.json(
      { ok: false, error: "auth_unconfigured" },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, consent_at")
    .eq("id", user.id)
    .maybeSingle();

  const existingFullName =
    typeof profile?.full_name === "string" ? profile.full_name.trim() : "";
  const bodyName = extractSafeProfileName(
    parsed.data.fullName ? { full_name: parsed.data.fullName } : undefined
  );
  const safeName =
    bodyName ??
    extractSafeProfileName(
      user.user_metadata as Record<string, unknown> | undefined
    );
  const consentAt =
    typeof profile?.consent_at === "string" && profile.consent_at
      ? profile.consent_at
      : new Date().toISOString();

  // Save consent_at and safe full_name only (never avatar_url or extra Google data)
  const { error: upsertErr } = await supabase.from("profiles").upsert(
    {
      id: user.id,
      consent_at: consentAt,
      ...(!existingFullName && safeName ? { full_name: safeName } : {}),
    },
    { onConflict: "id" }
  );

  if (upsertErr) {
    return NextResponse.json(
      { ok: false, error: "consent_save_failed" },
      { status: 500 }
    );
  }

  const res = NextResponse.json({ ok: true, consentAt });
  res.cookies.set(CONSENT_COOKIE, "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    httpOnly: true,
    sameSite: "lax",
  });
  return res;
}
