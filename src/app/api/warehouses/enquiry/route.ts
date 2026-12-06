import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/auth/supabase-server";
import { normalizeIndianMobile } from "@/lib/data/warehouseEnquiry";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, code: "SUPABASE_NOT_CONFIGURED", items: [] },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { ok: false, code: "AUTH_REQUIRED", error: "Sign in required." },
      { status: 401 }
    );
  }

  const { data, error } = await supabase
    .from("warehouse_enquiries")
    .select("id, warehouse_ref, crop, quantity_qtl, message, phone, created_at")
    .order("created_at", { ascending: false })
    .limit(25);

  if (error) {
    return NextResponse.json(
      { ok: false, code: "DB_ERROR", error: "Could not load enquiries." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    items: data ?? [],
  });
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, code: "SUPABASE_NOT_CONFIGURED" },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { ok: false, code: "AUTH_REQUIRED", error: "Please sign in first." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null) {
      return NextResponse.json(
        { ok: false, code: "INVALID_BODY" },
        { status: 400 }
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const warehouseRef =
    typeof body.warehouseRef === "string" ? body.warehouseRef.trim() : "";
  const crop = typeof body.crop === "string" ? body.crop.trim() : "";
  const quantityQtl = Number(body.quantityQtl);
  const rawMessage =
    typeof body.message === "string" ? body.message.trim() : "";
  const rawPhone = typeof body.phone === "string" ? body.phone : "";

  if (!warehouseRef) {
    return NextResponse.json(
      { ok: false, code: "WAREHOUSE_REQUIRED" },
      { status: 400 }
    );
  }

  const cleanPhone = normalizeIndianMobile(rawPhone);
  if (!cleanPhone) {
    return NextResponse.json(
      { ok: false, code: "INVALID_MOBILE" },
      { status: 400 }
    );
  }

  if (!Number.isFinite(quantityQtl) || quantityQtl <= 0) {
    return NextResponse.json(
      { ok: false, code: "INVALID_QUANTITY" },
      { status: 400 }
    );
  }

  if (rawMessage.length > 500) {
    return NextResponse.json(
      { ok: false, code: "MESSAGE_TOO_LONG" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("warehouse_enquiries")
    .insert({
      user_id: user.id,
      warehouse_ref: warehouseRef,
      crop: crop || null,
      quantity_qtl: quantityQtl,
      message: rawMessage || null,
      phone: cleanPhone,
    })
    .select("id, warehouse_ref, crop, quantity_qtl, message, phone, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { ok: false, code: "DB_ERROR", error: "Could not save enquiry." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      item: data,
    },
    { status: 201 }
  );
}
