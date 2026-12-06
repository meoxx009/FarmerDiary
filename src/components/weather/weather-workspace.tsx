"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  CloudRain,
  Droplets,
  ExternalLink,
  MapPin,
  Sprout,
  Thermometer,
  WifiOff,
  Wind,
} from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { useToday } from "@/hooks/use-today";
import { getDistrictCoordinates, INDIAN_LOCATIONS } from "@/lib/data";
import { db } from "@/lib/dexie";
import { deriveWeatherAdvice } from "@/lib/engine";
import {
  toWeatherForecastForAdvice,
  wmoToDayCondition,
  type NormalizedWeatherPayload,
} from "@/lib/open-meteo";
import type { SeasonType } from "@/lib/types";
import { useAppStore } from "@/stores/app-store";
import { Shimmer } from "@/components/motion";
import { LocationSheet } from "@/components/shell/location-sheet";
import {
  AIDisclaimer,
  Button,
  CropCombobox,
  ErrorRetry,
  Glass,
  HeadlineDot,
  LastUpdated,
  SelectField,
  SkeletonCard,
} from "@/components/ui";
import { AnimatedWeatherIcon } from "./animated-weather-icon";

const HourlyRainChart = dynamic(
  () => import("./hourly-rain-chart").then((m) => m.HourlyRainChart),
  {
    ssr: false,
    loading: () => <Shimmer rounded="card" className="h-[190px] w-full" />,
  }
);

const STALE_THRESHOLD_MS = 15 * 60 * 1000;

interface WeatherApiSuccess extends NormalizedWeatherPayload {
  ok: true;
  cached?: boolean;
  stale?: boolean;
}

interface StoredWeatherCache {
  payload: NormalizedWeatherPayload;
  savedAtMs: number;
}

function formatUpdatedTime(iso: string, locale: "hi" | "en"): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dt);
}

function fmtNum(val: number | null, suffix = ""): string {
  if (typeof val !== "number" || !Number.isFinite(val)) return "—";
  return `${val}${suffix}`;
}

export function WeatherWorkspace() {
  const { locale, t } = useI18n();
  const w = t.weatherPage;

  const storeCrop = useAppStore((s) => s.crop);
  const setStoreCrop = useAppStore((s) => s.setCrop);
  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);
  const geoLocation = useAppStore((s) => s.geoLocation);

  const { season: currentSeason } = useToday();
  const [seasonOverride, setSeasonOverride] = React.useState<SeasonType | null>(null);
  const season = seasonOverride ?? currentSeason.id;
  const [retryTick, setRetryTick] = React.useState(0);
  const [locationSheetOpen, setLocationSheetOpen] = React.useState(false);

  const coords = React.useMemo<{ lat: number; lng: number } | null>(() => {
    if (
      geoLocation &&
      Number.isFinite(geoLocation.latitude) &&
      Number.isFinite(geoLocation.longitude)
    ) {
      return { lat: geoLocation.latitude, lng: geoLocation.longitude };
    }
    if (stateCode && districtCode) {
      const districtCoords = getDistrictCoordinates(stateCode, districtCode);
      return { lat: districtCoords.lat, lng: districtCoords.lon };
    }
    return null;
  }, [geoLocation, stateCode, districtCode]);

  const locationLabel = React.useMemo(() => {
    if (stateCode && districtCode) {
      const st = INDIAN_LOCATIONS.find((s) => s.code === stateCode);
      const dt = st?.districts.find((d) => d.code === districtCode);
      if (st && dt) {
        return locale === "hi"
          ? `${dt.nameHi}, ${st.nameHi}`
          : `${dt.nameEn}, ${st.nameEn}`;
      }
      return `${districtCode}, ${stateCode}`;
    }
    if (geoLocation) {
      return t.location.gpsSuccess;
    }
    return t.location.unset;
  }, [stateCode, districtCode, geoLocation, locale, t.location.gpsSuccess, t.location.unset]);

  const requestKey = coords
    ? `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}:${retryTick}`
    : "no-location";

  const [state, setState] = React.useState<{
    key: string;
    weather: NormalizedWeatherPayload | null;
    isStale: boolean;
    failed: boolean;
  } | null>(null);

  const isLoading = coords !== null && state?.key !== requestKey;

  React.useEffect(() => {
    if (!coords) {
      return;
    }
    let active = true;
    const { lat, lng } = coords;
    const cacheKey = `weather-v2-cache:${lat.toFixed(3)},${lng.toFixed(3)}`;

    async function load() {
      let cachedEntry: StoredWeatherCache | null = null;
      try {
        const cachedRow = await db.preferences.get(cacheKey);
        if (cachedRow?.value) {
          const parsed = JSON.parse(cachedRow.value) as StoredWeatherCache;
          if (parsed && parsed.payload && Array.isArray(parsed.payload.daily)) {
            cachedEntry = parsed;
          }
        }
      } catch {
        cachedEntry = null;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (!active) return;
        setState({
          key: requestKey,
          weather: cachedEntry?.payload ?? null,
          isStale: Boolean(cachedEntry),
          failed: !cachedEntry,
        });
        return;
      }

      try {
        const res = await fetch(
          `/api/weather?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
        );
        if (res.ok) {
          const payload: unknown = await res.json();
          if (
            typeof payload === "object" &&
            payload !== null &&
            "ok" in payload &&
            (payload as WeatherApiSuccess).ok === true &&
            Array.isArray((payload as WeatherApiSuccess).daily)
          ) {
            const apiData = payload as WeatherApiSuccess;
            const normalized: NormalizedWeatherPayload = {
              source: apiData.source,
              fetchedAt: apiData.fetchedAt,
              timezone: apiData.timezone,
              current: apiData.current,
              today: apiData.today,
              daily: apiData.daily,
              hourlyRain: apiData.hourlyRain,
            };

            await db.preferences
              .put({
                key: cacheKey,
                value: JSON.stringify({
                  payload: normalized,
                  savedAtMs: Date.now(),
                } satisfies StoredWeatherCache),
                updatedAt: new Date().toISOString(),
              })
              .catch(() => undefined);

            if (!active) return;
            setState({
              key: requestKey,
              weather: normalized,
              isStale: Boolean(apiData.stale),
              failed: false,
            });
            return;
          }
        }
      } catch {
        // Fall through to cached or error state
      }

      if (!active) return;
      if (cachedEntry) {
        const ageMs = Date.now() - cachedEntry.savedAtMs;
        setState({
          key: requestKey,
          weather: cachedEntry.payload,
          isStale: ageMs >= STALE_THRESHOLD_MS || true,
          failed: false,
        });
      } else {
        setState({
          key: requestKey,
          weather: null,
          isStale: false,
          failed: true,
        });
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [coords, requestKey]);

  const seasonOptions = React.useMemo(
    () => [
      { value: "rabi", label: w.seasonTypes.rabi },
      { value: "kharif", label: w.seasonTypes.kharif },
      { value: "zaid", label: w.seasonTypes.zaid },
    ],
    [w.seasonTypes]
  );

  const weather = state?.key === requestKey ? state.weather : null;

  const adviceForecast = React.useMemo(() => {
    if (!weather || !coords) return null;
    return toWeatherForecastForAdvice(weather, coords.lat, coords.lng);
  }, [weather, coords]);

  const adviceCards = React.useMemo(
    () =>
      deriveWeatherAdvice({
        crop: storeCrop,
        season,
        forecast: adviceForecast,
      }),
    [storeCrop, season, adviceForecast]
  );

  const formatDayDate = (isoDate: string) => {
    const dt = new Date(`${isoDate}T00:00:00Z`);
    return dt.toLocaleDateString(locale === "hi" ? "hi-IN" : "en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      timeZone: "UTC",
    });
  };

  const todayConditionIcon = weather
    ? wmoToDayCondition(
        weather.current.conditionKey,
        weather.today.max,
        weather.current.windKmph
      )
    : "partly_cloudy";

  return (
    <div className="flex flex-col gap-6">
      {/* Header + Crop/Season controls */}
      <Glass variant="frost" diaryLines className="p-5 sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow">
              {w.eyebrow} • {locationLabel}
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
              <HeadlineDot text={w.title} dotSize="lg" />
            </h1>
            <p className="mt-2 max-w-2xl text-base text-ink-muted">
              {w.subtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:w-[380px]">
            <div>
              <p className="mb-1 text-xs font-semibold tracking-wider uppercase text-ink-muted">
                {w.cropLabel}
              </p>
              <CropCombobox
                ariaLabel={w.cropLabel}
                value={storeCrop}
                onChange={(val) => {
                  if (val) setStoreCrop(val);
                }}
              />
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold tracking-wider uppercase text-ink-muted">
                {w.seasonLabel}
              </p>
              <SelectField
                ariaLabel={w.seasonLabel}
                value={season}
                onValueChange={(v) => setSeasonOverride(v as SeasonType)}
                options={seasonOptions}
              />
            </div>
          </div>
        </div>
      </Glass>

      {/* Missing location state: show Set location CTA without fake default city */}
      {!coords ? (
        <Glass
          variant="blue"
          data-testid="weather-missing-location"
          className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-white/80">
              <MapPin className="h-4 w-4 text-ink" strokeWidth={1.6} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-ink">
                {w.locationMissingTitle}
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">{w.locationMissingDesc}</p>
            </div>
          </div>

          <Button
            type="button"
            variant="primary"
            onClick={() => setLocationSheetOpen(true)}
            data-testid="weather-set-location-cta"
          >
            {w.setLocationCta}
          </Button>
        </Glass>
      ) : (
        <>
          {/* Stale cached data warning */}
          {state?.isStale && weather && (
            <Glass
              variant="frost"
              role="status"
              data-testid="weather-stale-banner"
              className="border border-ink/15 bg-blue-soft/45 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-ink">
                <span className="flex items-center gap-2">
                  <WifiOff className="h-4 w-4 text-ink" strokeWidth={1.6} />
                  <span>{w.offlineCachedNotice}</span>
                </span>
                <LastUpdated
                  prefix={t.foundation.lastUpdatedPrefix}
                  timestamp={weather.fetchedAt}
                />
              </div>
            </Glass>
          )}

          {isLoading ? (
            <div className="flex flex-col gap-5">
              <SkeletonCard className="min-h-[240px]" />
              <SkeletonCard className="min-h-[180px]" />
            </div>
          ) : state?.failed || !weather ? (
            <div data-testid="weather-error-state">
              <ErrorRetry
                message={w.errorLoadMessage}
                retryLabel={w.retryBtn}
                onRetry={() => setRetryTick((n) => n + 1)}
              />
            </div>
          ) : (
            <>
              {/* Current & Today Card + Hourly Rain Chart */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <Glass variant="blue" className="p-5 sm:p-7 lg:col-span-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-4">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-ink/15 bg-white/80">
                        <AnimatedWeatherIcon condition={todayConditionIcon} size={50} />
                      </div>
                      <div>
                        <p className="eyebrow">{w.todayBadge}</p>
                        <p
                          data-testid="weather-current-temp"
                          className="key-number mt-0.5 tabular-nums text-ink"
                        >
                          {fmtNum(weather.current.temperature, "°C")}
                        </p>
                        <p
                          data-testid="weather-current-condition"
                          className="text-sm font-semibold text-ink"
                        >
                          {w.conditions[weather.current.conditionKey]}
                        </p>
                        <p className="mt-0.5 text-xs font-medium tabular-nums text-ink-muted">
                          {w.feelsLikeLabel}: {fmtNum(weather.current.feelsLike, "°C")} ·{" "}
                          {w.tempRangeLabel}: {fmtNum(weather.today.min, "°")} –{" "}
                          {fmtNum(weather.today.max, "°C")}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      {state?.isStale && (
                        <span className="rounded-full border border-ink/15 bg-white/85 px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                          {w.staleLabel}
                        </span>
                      )}
                      <LastUpdated
                        prefix={t.foundation.lastUpdatedPrefix}
                        timestamp={weather.fetchedAt}
                      />
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-ink/12 bg-white/70 p-3">
                      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-ink-muted">
                        <CloudRain className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>{w.rainProbLabel}</span>
                      </p>
                      <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                        {fmtNum(weather.today.rainProbability, "%")}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-ink/12 bg-white/70 p-3">
                      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-ink-muted">
                        <Thermometer className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>{w.feelsLikeLabel}</span>
                      </p>
                      <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                        {fmtNum(weather.current.feelsLike, "°C")}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-ink/12 bg-white/70 p-3">
                      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-ink-muted">
                        <Wind className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>{w.windLabel}</span>
                      </p>
                      <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                        {fmtNum(weather.current.windKmph, " km/h")}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-ink/12 bg-white/70 p-3">
                      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-ink-muted">
                        <Droplets className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>{w.humidityLabel}</span>
                      </p>
                      <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                        {fmtNum(weather.current.humidity, "%")}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink/12 pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span
                        data-testid="weather-source-line"
                        className="font-semibold text-ink"
                      >
                        {w.sourceUpdatedTemplate.replace(
                          "{time}",
                          formatUpdatedTime(weather.fetchedAt, locale)
                        )}
                      </span>
                      <a
                        href="https://open-meteo.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="weather-open-meteo-link"
                        className="inline-flex items-center gap-1 font-semibold text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink"
                      >
                        <span>{w.attributionLabel}</span>
                        <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                      </a>
                    </div>

                    <a
                      href="https://agromet.imd.gov.in/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1 font-bold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink"
                    >
                      <span>{w.imdLinkLabel}</span>
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </a>
                  </div>
                </Glass>

                <Glass variant="frost" className="p-5 sm:p-6 lg:col-span-5">
                  <h2 className="font-display text-lg font-bold text-ink">
                    {w.hourlyRainTitle}
                  </h2>
                  <div className="mt-3">
                    <HourlyRainChart
                      data={weather.hourlyRain ?? []}
                      probLabel={w.hourlyRainProbUnit}
                      mmLabel={w.hourlyRainMmUnit}
                    />
                  </div>
                </Glass>
              </div>

              {/* Horizontally scrollable 7-day forecast strip */}
              <Glass variant="frost" className="p-5 sm:p-6">
                <h2 className="font-display text-lg font-bold text-ink">
                  {w.stripTitle}
                </h2>

                <div
                  data-testid="weather-7day-strip"
                  className="mt-3 flex snap-x gap-3 overflow-x-auto pb-2"
                >
                  {weather.daily.map((day) => (
                    <div
                      key={day.date}
                      className="flex min-w-[148px] shrink-0 snap-start flex-col gap-2 rounded-2xl border border-ink/12 bg-white/70 p-3.5"
                    >
                      <p className="text-xs font-bold text-ink">
                        {formatDayDate(day.date)}
                      </p>
                      <div className="flex items-center justify-between">
                        <AnimatedWeatherIcon
                          condition={wmoToDayCondition(day.conditionKey, day.max)}
                          size={36}
                        />
                        <span className="font-display text-base font-extrabold tabular-nums text-ink">
                          {fmtNum(day.min, "°")}–{fmtNum(day.max, "°")}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-ink-muted">
                        {w.conditions[day.conditionKey]}
                      </p>
                      <div className="flex items-center justify-between border-t border-ink/10 pt-1.5 text-[11px] tabular-nums text-ink-muted">
                        <span>{fmtNum(day.rainProbability, "%")}</span>
                        <span>{fmtNum(day.rainMm, " mm")}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Glass>

              {/* Existing rule-based Advice Cards */}
              <div className="flex flex-col gap-3">
                <h2 className="font-display text-lg font-bold text-ink">
                  {w.adviceSectionTitle}
                </h2>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {adviceCards.map((card) => (
                    <Glass key={card.id} variant="frost" className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
                            <Sprout className="h-4 w-4 text-ink" strokeWidth={1.5} />
                          </span>
                          <h3 className="font-display text-base font-bold text-ink">
                            {locale === "hi" ? card.titleHi : card.titleEn}
                          </h3>
                        </div>
                      </div>

                      <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
                        {locale === "hi" ? card.adviceHi : card.adviceEn}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ink/10 pt-2.5 text-xs">
                        <span className="rounded-full border border-ink/15 bg-blue-soft/60 px-2.5 py-0.5 font-semibold text-ink">
                          {w.adviceSourcePrefix}{" "}
                          {card.verified ? card.source : w.generalGuidanceLabel}
                        </span>
                      </div>
                    </Glass>
                  ))}
                </div>
              </div>

              {/* Warning note + AIDisclaimer */}
              <Glass variant="clear" className="flex flex-col gap-3 p-4 sm:p-5">
                <p className="text-sm font-semibold text-ink">{w.warningNote}</p>
                <AIDisclaimer />
              </Glass>
            </>
          )}
        </>
      )}

      <LocationSheet open={locationSheetOpen} onOpenChange={setLocationSheetOpen} />
    </div>
  );
}
