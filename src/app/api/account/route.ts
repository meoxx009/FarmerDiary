import { NextResponse, type NextRequest } from "next/server";
import { CONSENT_COOKIE } from "@/lib/auth/cookies";
import { deleteAccountSchema } from "@/lib/auth/schemas";
import { createSupabaseAdminClient } from "@/lib/auth/supabase-admin";
import {
  createSupabaseServerClient,
  isSupabaseConfiguredServer,
} from "@/lib/auth/supabase-server";

export async function DELETE(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = deleteAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Confirmation text DELETE is required" },
      { status: 400 }
    );
  }

  if (isSupabaseConfiguredServer()) {
    const supabase = await createSupabaseServerClient();
    const admin = createSupabaseAdminClient();
    if (!supabase || !admin) {
      return NextResponse.json(
        { error: "Account deletion service unavailable" },
        { status: 503 }
      );
    }

    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { error: deleteErr } = await admin.auth.admin.deleteUser(user.id);
    if (deleteErr) {
      return NextResponse.json(
        { error: "Failed to delete user account" },
        { status: 500 }
      );
    }

    await supabase.auth.signOut().catch(() => undefined);
  }

  const res = NextResponse.json({
    deleted: true,
    mode: isSupabaseConfiguredServer() ? "supabase" : "demo",
  });
  res.cookies.set("fd-demo-auth", "", { path: "/", maxAge: 0 });
  res.cookies.set("fd-demo-uid", "", { path: "/", maxAge: 0 });
  res.cookies.set("fd-guest", "", { path: "/", maxAge: 0 });
  res.cookies.set("fd-onboarded", "", { path: "/", maxAge: 0 });
  res.cookies.set(CONSENT_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
