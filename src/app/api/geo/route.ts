import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/api-guard";

// 🔍 TODO: Confirm the geocoding provider's (Nominatim / OpenStreetMap) usage policy,
// attribution requirements, and rate limits before public demo/deployment.

interface GeoCacheEntry {
  stateName: string;
  districtName: string;
  expiresAt: number;
}

interface NominatimAddress {
  state?: string;
  state_district?: string;
  county?: string;
  city?: string;
  town?: string;
}

interface NominatimResponse {
  address?: NominatimAddress;
}

const GEO_CACHE = new Map<string, GeoCacheEntry>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const USER_AGENT = "FarmerDiary/1.0 (farmer-decision-app)";

export async function GET(request: NextRequest) {
  const guard = await requireApiSession(request, "geo", 30);
  if (!guard.ok) {
    return guard.response;
  }

  const { searchParams } = new URL(request.url);
  const latRaw = searchParams.get("lat");
  const lonRaw = searchParams.get("lon");

  const lat = latRaw !== null ? Number(latRaw) : NaN;
  const lon = lonRaw !== null ? Number(lonRaw) : NaN;

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return NextResponse.json(
      { ok: false, error: "invalid_coordinates" },
      { status: 400 }
    );
  }

  const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const now = Date.now();
  const cached = GEO_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return NextResponse.json({
      ok: true,
      stateName: cached.stateName,
      districtName: cached.districtName,
      cached: true,
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    const upstreamUrl = new URL("https://nominatim.openstreetmap.org/reverse");
    upstreamUrl.searchParams.set("format", "jsonv2");
    upstreamUrl.searchParams.set("lat", String(lat));
    upstreamUrl.searchParams.set("lon", String(lon));
    upstreamUrl.searchParams.set("zoom", "10");
    upstreamUrl.searchParams.set("addressdetails", "1");

    const res = await fetch(upstreamUrl.toString(), {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "upstream_error" },
        { status: 502 }
      );
    }

    const data = (await res.json()) as NominatimResponse;
    const addr = data.address;
    const stateName = addr?.state?.trim() ?? "";
    const districtName = (
      addr?.state_district ??
      addr?.county ??
      addr?.city ??
      addr?.town ??
      ""
    )
      .replace(/\s+District$/i, "")
      .trim();

    if (!stateName && !districtName) {
      return NextResponse.json(
        { ok: false, error: "not_found" },
        { status: 404 }
      );
    }

    GEO_CACHE.set(cacheKey, {
      stateName,
      districtName,
      expiresAt: now + CACHE_TTL_MS,
    });

    return NextResponse.json({
      ok: true,
      stateName,
      districtName,
      cached: false,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "reverse_geocode_failed" },
      { status: 502 }
    );
  }
}
