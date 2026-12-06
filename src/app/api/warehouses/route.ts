import { NextRequest, NextResponse } from "next/server";
import { loadWarehousesServer } from "@/lib/data/server/wdra-loader";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const state = searchParams.get("state") ?? undefined;
  const district = searchParams.get("district") ?? undefined;
  const typeParam = searchParams.get("type");
  const type =
    typeParam === "cold" || typeParam === "dry" ? typeParam : undefined;
  const wdraOnly = searchParams.get("wdraOnly") === "true";

  const loaded = await loadWarehousesServer({
    state,
    district,
    type,
    wdraOnly,
  });

  return NextResponse.json({
    ok: true,
    sourceMode: loaded.sourceMode,
    lastLoadedAt: loaded.lastLoadedAt,
    items: loaded.items,
  });
}
