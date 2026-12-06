import { NextRequest, NextResponse } from "next/server";
import {
  buildOpenMeteoForecastUrl,
  normalizeOpenMeteoResponse,
  type NormalizedWeatherPayload,
  type OpenMeteoForecastRaw,
} from "@/lib/open-meteo";

interface WeatherCacheEntry {
  data: NormalizedWeatherPayload;
  expiresAt: number;
}

const WEATHER_CACHE = new Map<string, WeatherCacheEntry>();
const CACHE_TTL_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const latRaw = searchParams.get("lat");
  const lngRaw = searchParams.get("lng") ?? searchParams.get("lon");

  if (!latRaw?.trim() || !lngRaw?.trim()) {
    return NextResponse.json(
      { ok: false, code: "LOCATION_REQUIRED", error: "LOCATION_REQUIRED" },
      { status: 400 }
    );
  }

  const lat = Number(latRaw);
  const lng = Number(lngRaw);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json(
      { ok: false, code: "INVALID_COORDS", error: "INVALID_COORDS" },
      { status: 400 }
    );
  }

  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const now = Date.now();
  const cached = WEATHER_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return NextResponse.json({
      ok: true,
      cached: true,
      stale: false,
      ...cached.data,
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(buildOpenMeteoForecastUrl(lat, lng), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      next: { revalidate: 900 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, code: "UPSTREAM_ERROR", error: "open_meteo_upstream_error" },
        { status: 502 }
      );
    }

    const raw = (await res.json()) as OpenMeteoForecastRaw;
    const normalized = normalizeOpenMeteoResponse(raw);
    if (!normalized) {
      return NextResponse.json(
        { ok: false, code: "UPSTREAM_EMPTY", error: "open_meteo_empty" },
        { status: 502 }
      );
    }

    WEATHER_CACHE.set(cacheKey, {
      data: normalized,
      expiresAt: now + CACHE_TTL_MS,
    });

    return NextResponse.json({
      ok: true,
      cached: false,
      stale: false,
      ...normalized,
    });
  } catch {
    return NextResponse.json(
      { ok: false, code: "UPSTREAM_UNREACHABLE", error: "open_meteo_unreachable" },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}
