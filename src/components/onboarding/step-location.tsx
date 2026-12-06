"use client";

import * as React from "react";
import {
  AlertTriangle,
  Check,
  MapPin,
  Navigation,
  Search,
  Trash2,
} from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { getDistricts, getStates } from "@/lib/data";
import { searchAndRankItems } from "@/lib/search/combobox-search";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/lib/utils";
import { Button, Chip, Glass, Input, Label } from "@/components/ui";

type GeoStatus =
  | "idle"
  | "loading"
  | "success"
  | "denied"
  | "timeout"
  | "unavailable";

const emptySubscribe = () => () => {};

function isSecureGeoOrigin(): boolean {
  if (typeof window === "undefined") return true;
  const { protocol, hostname } = window.location;
  const isLocal =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  return Boolean(window.isSecureContext) && (protocol === "https:" || isLocal);
}

export function StepLocation() {
  const { locale, t } = useI18n();
  const ob = t.onboarding;

  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);
  const storedGeoLocation = useAppStore((s) => s.geoLocation);
  const locationConsent = useAppStore((s) => s.consentFlags.location);
  const setLocation = useAppStore((s) => s.setLocation);
  const setGeoLocation = useAppStore((s) => s.setGeoLocation);
  const clearLocation = useAppStore((s) => s.clearLocation);
  const setConsentFlag = useAppStore((s) => s.setConsentFlag);

  const isSecureOrigin = React.useSyncExternalStore(
    emptySubscribe,
    isSecureGeoOrigin,
    () => true
  );

  const [geoStatus, setGeoStatus] = React.useState<GeoStatus>(
    storedGeoLocation ? "success" : "idle"
  );
  const [consentNotice, setConsentNotice] = React.useState(false);
  const [stateSearch, setStateSearch] = React.useState("");
  const [districtSearch, setDistrictSearch] = React.useState("");

  const allStates = getStates();

  const activeStateObj = React.useMemo(
    () =>
      allStates.find((s) => s.code === (stateCode || "mp")) ??
      allStates[0],
    [allStates, stateCode]
  );

  const filteredStates = React.useMemo(() => {
    const searchable = allStates.map((s) => ({
      value: s.code,
      label: s.nameEn,
      secondaryLabel: s.nameHi,
      aliases: [s.code],
      st: s,
    }));
    return searchAndRankItems(searchable, stateSearch).map((i) => i.st);
  }, [allStates, stateSearch]);

  const filteredDistricts = React.useMemo(() => {
    const list = getDistricts(activeStateObj?.code ?? "mp");
    const searchable = list.map((d) => ({
      value: d.code,
      label: d.nameEn,
      secondaryLabel: d.nameHi,
      aliases: [d.code],
      dt: d,
    }));
    return searchAndRankItems(searchable, districtSearch).map((i) => i.dt);
  }, [activeStateObj, districtSearch]);

  const selectedLabel = React.useMemo(() => {
    if (!stateCode || !districtCode) return null;
    const st = allStates.find((s) => s.code === stateCode);
    const dt = st?.districts.find((d) => d.code === districtCode);
    if (!st || !dt) return `${districtCode}, ${stateCode}`;
    return locale === "hi"
      ? `${dt.nameHi}, ${st.nameHi}`
      : `${dt.nameEn}, ${st.nameEn}`;
  }, [allStates, stateCode, districtCode, locale]);

  const handleUseLocation = () => {
    if (!isSecureOrigin) {
      return;
    }
    if (!locationConsent) {
      setConsentNotice(true);
      return;
    }
    setConsentNotice(false);

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoStatus("unavailable");
      return;
    }

    setGeoStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp || Date.now(),
        });
        setGeoStatus("success");
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGeoStatus("denied");
        } else if (err.code === err.TIMEOUT) {
          setGeoStatus("timeout");
        } else {
          setGeoStatus("unavailable");
        }
      },
      { timeout: 8000, maximumAge: 300000 }
    );
  };

  const handleSelectState = (nextStateCode: string) => {
    const st = allStates.find((s) => s.code === nextStateCode);
    const firstDist = st?.districts[0]?.code ?? "bhopal";
    setLocation(nextStateCode, firstDist);
    setDistrictSearch("");
  };

  const handleSelectDistrict = (nextDistrictCode: string) => {
    const stCode = stateCode || activeStateObj?.code || "mp";
    setLocation(stCode, nextDistrictCode);
  };

  const handleDeleteLocation = () => {
    clearLocation();
    setGeoStatus("idle");
  };

  const errorBannerText = !isSecureOrigin
    ? t.location.gpsInsecure
    : geoStatus === "denied"
      ? ob.statusDenied
      : geoStatus === "timeout"
        ? ob.statusTimeout
        : geoStatus === "unavailable"
          ? t.location.gpsUnavailable
          : undefined;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-2xl font-extrabold text-ink">
          {ob.step2Title}
        </h2>
        <p className="text-base text-ink-muted">{ob.step2Why}</p>
      </div>

      {/* Consent checkbox + Use my location */}
      <Glass variant="clear" className="flex flex-col gap-3 p-4">
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 select-none">
          <input
            type="checkbox"
            checked={locationConsent}
            onChange={(e) => {
              setConsentFlag("location", e.target.checked);
              if (e.target.checked) setConsentNotice(false);
            }}
            className="sr-only"
          />
          <span
            aria-hidden="true"
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors",
              locationConsent
                ? "border-ink bg-lime text-ink"
                : "border-ink/30 bg-white/80 text-transparent"
            )}
          >
            <Check className="h-4 w-4" strokeWidth={2} />
          </span>
          <span className="text-sm font-medium text-ink">{ob.consentLabel}</span>
        </label>

        {consentNotice && (
          <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-ink">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" strokeWidth={1.5} />
            <span>{ob.consentRequired}</span>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            disabled={!isSecureOrigin || geoStatus === "loading"}
            loading={geoStatus === "loading"}
            onClick={handleUseLocation}
          >
            <Navigation className="mr-2 inline h-4 w-4" strokeWidth={1.5} />
            {geoStatus === "loading" ? ob.detecting : ob.useLocationBtn}
          </Button>

          {(geoStatus === "success" || storedGeoLocation) && isSecureOrigin && (
            <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-ink/20 bg-blue px-3.5 py-1.5 text-sm font-semibold text-ink">
              <Check className="h-4 w-4 text-ink" strokeWidth={2} />
              <span>{t.location.gpsSuccess}</span>
            </span>
          )}

          {selectedLabel && (
            <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-ink/20 bg-blue-soft px-3.5 py-1.5 text-sm font-semibold text-ink">
              <MapPin className="h-4 w-4 text-ink" strokeWidth={1.5} />
              <span>{selectedLabel}</span>
            </span>
          )}
        </div>

        {errorBannerText && (
          <p role="status" className="flex items-start gap-2 text-sm text-ink">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-warn"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{errorBannerText}</span>
          </p>
        )}
      </Glass>

      {/* Searchable Manual State -> District selectors */}
      <Glass variant="clear" className="flex flex-col gap-4 p-4 sm:p-5">
        <p className="eyebrow">{ob.manualHeading}</p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* State search + chips */}
          <div className="flex flex-col gap-2">
            <Label htmlFor="onboard-state-search">{ob.stateLabel}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.5}
              />
              <Input
                id="onboard-state-search"
                value={stateSearch}
                onChange={(e) => setStateSearch(e.target.value)}
                placeholder={ob.searchStatePlaceholder}
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {filteredStates.length === 0 ? (
                <p className="text-xs text-ink-muted">{ob.noResults}</p>
              ) : (
                filteredStates.map((st) => (
                  <Chip
                    key={st.code}
                    selected={stateCode === st.code}
                    onClick={() => handleSelectState(st.code)}
                  >
                    {locale === "hi" ? st.nameHi : st.nameEn}
                  </Chip>
                ))
              )}
            </div>
          </div>

          {/* District search + chips */}
          <div className="flex flex-col gap-2">
            <Label htmlFor="onboard-district-search">{ob.districtLabel}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.5}
              />
              <Input
                id="onboard-district-search"
                value={districtSearch}
                onChange={(e) => setDistrictSearch(e.target.value)}
                placeholder={ob.searchDistrictPlaceholder}
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {filteredDistricts.length === 0 ? (
                <p className="text-xs text-ink-muted">{ob.noResults}</p>
              ) : (
                filteredDistricts.map((dt) => (
                  <Chip
                    key={dt.code}
                    selected={districtCode === dt.code}
                    onClick={() => handleSelectDistrict(dt.code)}
                  >
                    {locale === "hi" ? dt.nameHi : dt.nameEn}
                  </Chip>
                ))
              )}
            </div>
          </div>
        </div>
      </Glass>

      {/* Privacy line + Clear location */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/12 pt-3">
        <p className="text-xs text-ink-muted">{ob.privacyLine}</p>

        {(stateCode || districtCode || storedGeoLocation || locationConsent) && (
          <Button variant="ghost" size="sm" onClick={handleDeleteLocation}>
            <Trash2 className="mr-1.5 inline h-4 w-4 text-warn" strokeWidth={1.5} />
            <span>{ob.deleteLocation}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
