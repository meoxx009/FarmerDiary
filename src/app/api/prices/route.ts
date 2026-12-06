import { NextRequest, NextResponse } from "next/server";
import {
  getHistory,
  getLatestPrice,
  getLatestPricesForCrop,
} from "@/lib/data/prices";
import { fetchAgmarknetLive } from "@/lib/data/server/agmarknet";
import { getStoredPriceHistory } from "@/lib/data/server/history-store";

function isRealMandiDataEnabled(): boolean {
  return (
    process.env.DATA_MODE === "live" &&
    process.env.DATA_GOV_UNITS_CONFIRMED === "true"
  );
}

const PRICES_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=18000",
} as const;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") ?? "latest";
  const crop = searchParams.get("crop")?.trim() ?? "";
  const state = searchParams.get("state")?.trim() ?? "";
  const district = searchParams.get("district")?.trim() ?? "";
  const mandi = searchParams.get("mandi")?.trim() ?? "";
  const monthsRaw = Number(searchParams.get("months") ?? "6");
  const months = Number.isFinite(monthsRaw) && monthsRaw > 0 ? monthsRaw : 6;

  if (!crop) {
    return NextResponse.json(
      { ok: false, error: "crop_required" },
      { status: 400 }
    );
  }

  const realEnabled = isRealMandiDataEnabled();
  const unitsConfirmed = process.env.DATA_GOV_UNITS_CONFIRMED === "true";

  if (!realEnabled) {
    if (type === "history") {
      if (!mandi) {
        return NextResponse.json(
          { ok: false, error: "mandi_required" },
          { status: 400 }
        );
      }
      const series = await getHistory(crop, mandi, months, "demo");
      return NextResponse.json(
        {
          ok: true,
          mode: "demo",
          unitsConfirmed,
          series,
        },
        { headers: PRICES_CACHE_HEADERS }
      );
    }

    if (type === "all") {
      const records = await getLatestPricesForCrop(crop, "demo");
      return NextResponse.json(
        {
          ok: true,
          status: 200,
          cached: false,
          mode: "demo",
          unitsConfirmed,
          records,
          fetchedAt: records[0]?.fetchedAt ?? new Date().toISOString(),
        },
        { headers: PRICES_CACHE_HEADERS }
      );
    }

    const record = await getLatestPrice(crop, mandi || "bhopal", "demo");
    return NextResponse.json(
      {
        ok: true,
        status: 200,
        cached: false,
        mode: "demo",
        unitsConfirmed,
        record,
        fetchedAt: record?.fetchedAt ?? new Date().toISOString(),
      },
      { headers: PRICES_CACHE_HEADERS }
    );
  }

  if (type === "history") {
    if (!mandi) {
      return NextResponse.json(
        { ok: false, error: "mandi_required" },
        { status: 400 }
      );
    }
    const series = await getStoredPriceHistory(crop, mandi, months);
    return NextResponse.json(
      {
        ok: true,
        mode: "live",
        unitsConfirmed,
        series,
      },
      { headers: PRICES_CACHE_HEADERS }
    );
  }

  const liveRes = await fetchAgmarknetLive({
    commodity: crop,
    market:
      type === "latest" && (mandi || district || state)
        ? mandi || district || state
        : undefined,
  });

  if (type === "all") {
    return NextResponse.json(
      {
        ok: liveRes.ok,
        status: liveRes.status,
        cached: liveRes.cached,
        mode: "live",
        unitsConfirmed,
        records: liveRes.records,
        fetchedAt: liveRes.fetchedAt,
      },
      {
        status: liveRes.ok ? 200 : 502,
        headers: liveRes.ok ? PRICES_CACHE_HEADERS : undefined,
      }
    );
  }

  const record = liveRes.records[0] ?? null;
  return NextResponse.json(
    {
      ok: liveRes.ok,
      status: liveRes.status,
      cached: liveRes.cached,
      mode: "live",
      unitsConfirmed,
      record,
      fetchedAt: liveRes.fetchedAt,
    },
    {
      status: liveRes.ok ? 200 : 502,
      headers: liveRes.ok ? PRICES_CACHE_HEADERS : undefined,
    }
  );
}
