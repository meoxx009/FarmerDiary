import { NextRequest, NextResponse } from "next/server";
import { getDistrictCoordinates, INDIAN_LOCATIONS } from "@/lib/data/locations";
import {
  buildOpenMeteoForecastUrl,
  normalizeOpenMeteoResponse,
  type NormalizedWeatherPayload,
  type OpenMeteoForecastRaw,
} from "@/lib/open-meteo";

interface WeatherCacheEntry {
  data: NormalizedWeatherPayload;
  savedAtMs: number;
  expiresAt: number;
}

const WEATHER_CACHE = new Map<string, WeatherCacheEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000;
const STALE_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

function buildStaleResponse(cached: WeatherCacheEntry) {
  return NextResponse.json({
    ...cached.data,
    ok: true,
    status: "OK" as const,
    cached: true,
    stale: true,
    data: cached.data,
    updatedAt: cached.data.fetchedAt,
    source: "Open-Meteo" as const,
  });
}

function buildNoDataResponse(code: string) {
  return NextResponse.json({
    ok: false,
    status: "NO_DATA" as const,
    data: null,
    updatedAt: null,
    source: "Open-Meteo" as const,
    code,
    error: code,
  });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const latRaw = searchParams.get("lat");
  const lngRaw = searchParams.get("lng") ?? searchParams.get("lon");
  const stateParam = searchParams.get("state")?.trim() ?? "";
  const districtParam = searchParams.get("district")?.trim() ?? "";

  let lat: number | null = null;
  let lng: number | null = null;

  if (latRaw?.trim() && lngRaw?.trim()) {
    lat = Number(latRaw);
    lng = Number(lngRaw);
  } else if (stateParam && districtParam) {
    const matchedState = INDIAN_LOCATIONS.find(
      (s) =>
        s.code.toLowerCase() === stateParam.toLowerCase() ||
        s.nameEn.toLowerCase() === stateParam.toLowerCase()
    );
    const matchedDistrict = matchedState?.districts.find(
      (d) =>
        d.code.toLowerCase() === districtParam.toLowerCase() ||
        d.nameEn.toLowerCase() === districtParam.toLowerCase()
    );
    if (matchedState && matchedDistrict) {
      const coords = getDistrictCoordinates(
        matchedState.code,
        matchedDistrict.code
      );
      lat = coords.lat;
      lng = coords.lon;
    }
  }

  if (lat === null || lng === null) {
    return NextResponse.json({
      ok: false,
      status: "NEEDS_LOCATION" as const,
      data: null,
      updatedAt: null,
      source: "Open-Meteo" as const,
      code: "NEEDS_LOCATION",
      error: "LOCATION_REQUIRED",
    });
  }

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json(
      {
        ok: false,
        status: "NO_DATA" as const,
        data: null,
        updatedAt: null,
        source: "Open-Meteo" as const,
        code: "INVALID_COORDS",
        error: "INVALID_COORDS",
      },
      { status: 400 }
    );
  }

  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const now = Date.now();
  const cached = WEATHER_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return NextResponse.json({
      ...cached.data,
      ok: true,
      status: "OK" as const,
      cached: true,
      stale: false,
      data: cached.data,
      updatedAt: cached.data.fetchedAt,
      source: "Open-Meteo" as const,
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(buildOpenMeteoForecastUrl(lat, lng), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      next: { revalidate: 1800 },
    });

    if (!res.ok) {
      if (cached && now - cached.savedAtMs < STALE_MAX_AGE_MS) {
        return buildStaleResponse(cached);
      }
      return buildNoDataResponse("UPSTREAM_ERROR");
    }

    const raw = (await res.json()) as OpenMeteoForecastRaw;
    const normalized = normalizeOpenMeteoResponse(raw);
    if (!normalized) {
      if (cached && now - cached.savedAtMs < STALE_MAX_AGE_MS) {
        return buildStaleResponse(cached);
      }
      return buildNoDataResponse("UPSTREAM_EMPTY");
    }

    WEATHER_CACHE.set(cacheKey, {
      data: normalized,
      savedAtMs: now,
      expiresAt: now + CACHE_TTL_MS,
    });

    return NextResponse.json({
      ...normalized,
      ok: true,
      status: "OK" as const,
      cached: false,
      stale: false,
      data: normalized,
      updatedAt: normalized.fetchedAt,
      source: "Open-Meteo" as const,
    });
  } catch {
    if (cached && now - cached.savedAtMs < STALE_MAX_AGE_MS) {
      return buildStaleResponse(cached);
    }
    return buildNoDataResponse("UPSTREAM_UNREACHABLE");
  } finally {
    clearTimeout(timer);
  }
}
