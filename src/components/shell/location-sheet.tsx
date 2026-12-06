"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, Check, MapPin, Navigation, Trash2, X } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { getDistricts, getStates } from "@/lib/data/locations";
import { useAppStore } from "@/stores/app-store";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Label } from "@/components/ui/input";
import { SearchCombobox } from "@/components/ui/search-combobox";

type GpsStatus = "idle" | "loading" | "success" | "denied" | "timeout" | "unavailable";

const emptySubscribe = () => () => {};

function isSecureGeoOrigin(): boolean {
  if (typeof window === "undefined") return true;
  const { protocol, hostname } = window.location;
  const isLocal =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  return Boolean(window.isSecureContext) && (protocol === "https:" || isLocal);
}

function LocationSheetBody({ onClose }: { onClose: () => void }) {
  const { locale, t } = useI18n();
  const storedState = useAppStore((s) => s.state);
  const storedDistrict = useAppStore((s) => s.district);
  const storedGeoLocation = useAppStore((s) => s.geoLocation);
  const locationConsent = useAppStore((s) => s.consentFlags.location);
  const setLocation = useAppStore((s) => s.setLocation);
  const setGeoLocation = useAppStore((s) => s.setGeoLocation);
  const clearLocation = useAppStore((s) => s.clearLocation);

  const isSecureOrigin = React.useSyncExternalStore(
    emptySubscribe,
    isSecureGeoOrigin,
    () => true
  );

  const [draftState, setDraftState] = React.useState(storedState || "mp");
  const [draftDistrict, setDraftDistrict] = React.useState(storedDistrict || "bhopal");
  const [gpsStatus, setGpsStatus] = React.useState<GpsStatus>(
    storedGeoLocation ? "success" : "idle"
  );

  const allStates = getStates();
  const districtOptions = React.useMemo(
    () => getDistricts(draftState),
    [draftState]
  );

  const handleStateChange = (nextState: string | null) => {
    const safeState = nextState ?? "mp";
    setDraftState(safeState);
    const districts = getDistricts(safeState);
    setDraftDistrict(districts[0]?.code ?? "bhopal");
  };

  const handleDetectLocation = () => {
    if (!isSecureOrigin) {
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("unavailable");
      return;
    }
    setGpsStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp || Date.now(),
        });
        setGpsStatus("success");
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus("denied");
        } else if (err.code === err.TIMEOUT) {
          setGpsStatus("timeout");
        } else {
          setGpsStatus("unavailable");
        }
      },
      { timeout: 8000, maximumAge: 300000 }
    );
  };

  const handleSave = () => {
    setLocation(draftState, draftDistrict);
    onClose();
  };

  const handleClear = () => {
    clearLocation();
    setGpsStatus("idle");
  };

  const errorMessage = !isSecureOrigin
    ? t.location.gpsInsecure
    : gpsStatus === "denied"
      ? t.location.gpsDenied
      : gpsStatus === "timeout"
        ? t.location.gpsTimeout
        : gpsStatus === "unavailable"
          ? t.location.gpsUnavailable
          : null;

  const hasSavedLocation = Boolean(
    storedState || storedDistrict || storedGeoLocation || locationConsent
  );

  return (
    <Glass variant="frost" className="flex flex-col gap-5 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
            <MapPin className="h-4 w-4 text-ink" strokeWidth={1.5} />
          </span>
          <div>
            <Dialog.Title className="font-display text-xl font-extrabold text-ink">
              {t.location.sheetTitle}
            </Dialog.Title>
            <Dialog.Description
              data-testid="location-purpose-line"
              className="text-sm text-ink-muted"
            >
              {t.location.sheetDesc}
            </Dialog.Description>
          </div>
        </div>

        <Dialog.Close asChild>
          <button
            type="button"
            aria-label={t.nav.closeSheet}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white/75 text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </Dialog.Close>
      </div>

      <div className="flex flex-col gap-2.5">
        <Button
          variant="secondary"
          showDot={false}
          loading={gpsStatus === "loading"}
          disabled={!isSecureOrigin || gpsStatus === "loading"}
          onClick={handleDetectLocation}
          data-testid="location-detect-btn"
          className="w-full"
        >
          <Navigation className="mr-2 inline h-4 w-4" strokeWidth={1.5} />
          {gpsStatus === "loading" ? t.location.gpsLoading : t.location.gpsButton}
        </Button>

        {(gpsStatus === "success" || storedGeoLocation) && isSecureOrigin && (
          <div
            role="status"
            data-testid="location-set-badge"
            className="inline-flex w-fit items-center gap-1.5 rounded-full border border-ink/15 bg-blue-soft px-3 py-1 text-xs font-semibold text-ink"
          >
            <Check className="h-3.5 w-3.5 text-ink" strokeWidth={2} aria-hidden="true" />
            <span>{t.location.gpsSuccess}</span>
          </div>
        )}

        {errorMessage && (
          <p
            role="status"
            data-testid="location-error-msg"
            className="flex items-start gap-2 text-sm font-medium text-ink"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-warn"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </p>
        )}
      </div>

      <div
        data-testid="location-manual-fallback"
        className="flex flex-col gap-3 border-t border-ink/12 pt-4"
      >
        <p className="eyebrow">{t.location.manualTitle}</p>

        <div className="flex flex-col gap-1.5">
          <Label>{t.location.stateLabel}</Label>
          <SearchCombobox
            ariaLabel={t.location.stateLabel}
            placeholder={t.location.statePlaceholder}
            searchPlaceholder={t.combobox.searchPlaceholder}
            emptyText={t.combobox.emptyText}
            value={draftState}
            onChange={(val) => handleStateChange(val)}
            items={allStates.map((st) => ({
              value: st.code,
              label: locale === "hi" ? st.nameHi : st.nameEn,
              secondaryLabel: locale === "hi" ? st.nameEn : st.nameHi,
              aliases: [st.code],
            }))}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>{t.location.districtLabel}</Label>
          <SearchCombobox
            ariaLabel={t.location.districtLabel}
            placeholder={t.location.districtPlaceholder}
            searchPlaceholder={t.combobox.searchPlaceholder}
            emptyText={t.combobox.emptyText}
            value={draftDistrict}
            onChange={(val) => {
              if (val) setDraftDistrict(val);
            }}
            items={districtOptions.map((dt) => ({
              value: dt.code,
              label: locale === "hi" ? dt.nameHi : dt.nameEn,
              secondaryLabel: locale === "hi" ? dt.nameEn : dt.nameHi,
              aliases: [dt.code],
            }))}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {hasSavedLocation && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClear}
            data-testid="location-clear-btn"
          >
            <Trash2 className="mr-1.5 inline h-4 w-4 text-warn" strokeWidth={1.5} />
            {t.location.clearButton}
          </Button>
        )}

        <Button
          variant="primary"
          onClick={handleSave}
          data-testid="location-save-btn"
          className="ml-auto"
        >
          {t.location.saveButton}
        </Button>
      </div>
    </Glass>
  );
}

export interface LocationSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LocationSheet({ open, onOpenChange }: LocationSheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-xs" />
        <Dialog.Content
          data-testid="location-sheet-dialog"
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 focus:outline-none"
        >
          {open ? <LocationSheetBody onClose={() => onOpenChange(false)} /> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
