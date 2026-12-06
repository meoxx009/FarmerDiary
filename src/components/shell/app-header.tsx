"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { LayoutGrid, MapPin, Settings, Wheat } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { useAppStore } from "@/stores/app-store";
import { INDIAN_LOCATIONS } from "@/lib/data/locations";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import { Glass } from "@/components/ui/glass";
import { SeasonChip } from "./season-chip";

const LocationSheet = dynamic(
  () => import("./location-sheet").then((m) => m.LocationSheet),
  { ssr: false }
);
const MoreSheet = dynamic(
  () => import("./more-sheet").then((m) => m.MoreSheet),
  { ssr: false }
);
const SettingsMenu = dynamic(
  () => import("./settings-menu").then((m) => m.SettingsMenu),
  { ssr: false }
);

function getInitials(fullName?: string | null, email?: string | null): string {
  const clean = (fullName ?? "").trim();
  if (clean) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = Array.from(parts[0])[0] ?? "";
      const last = Array.from(parts[parts.length - 1])[0] ?? "";
      return `${first}${last}`.toUpperCase();
    }
    const chars = Array.from(parts[0] ?? "");
    return chars.slice(0, 2).join("").toUpperCase();
  }
  const emailChar = Array.from((email ?? "").trim())[0];
  return (emailChar || "F").toUpperCase();
}

export function AppHeader() {
  const { locale, t } = useI18n();
  const auth = useAuthSession();
  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);

  const [locationOpen, setLocationOpen] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);

  const locationLabel = React.useMemo(() => {
    if (districtCode && stateCode) {
      const st = INDIAN_LOCATIONS.find((s) => s.code === stateCode);
      const dist = st?.districts.find((d) => d.code === districtCode);
      if (st && dist) {
        return locale === "hi"
          ? `${dist.nameHi}, ${st.nameHi}`
          : `${dist.nameEn}, ${st.nameEn}`;
      }
      return `${districtCode}, ${stateCode}`;
    }
    return t.location.unset;
  }, [districtCode, stateCode, locale, t.location.unset]);

  const userInitials = React.useMemo(() => {
    if (auth.status === "authenticated" && auth.user) {
      return getInitials(auth.user.fullName, auth.user.email);
    }
    return null;
  }, [auth.status, auth.user]);

  return (
    <>
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 print:hidden">
        <Glass
          variant="frost"
          refractionEdge
          pill
          className="mx-auto flex min-h-[58px] max-w-7xl items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-5"
        >
          {/* Brand */}
          <Link
            href="/home"
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full pr-1 sm:gap-2 sm:pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-blue-soft sm:h-9 sm:w-9">
              <Wheat className="h-4 w-4 text-ink" strokeWidth={1.5} />
            </span>
            <span className="font-display text-xs font-extrabold tracking-tight text-ink sm:text-base">
              {t.brand.name}
            </span>
          </Link>

          {/* Controls */}
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            {/* Desktop SeasonChip */}
            <SeasonChip className="hidden md:inline-flex" />

            {/* LocationChip */}
            <button
              type="button"
              onClick={() => setLocationOpen(true)}
              aria-label={t.location.chipAria}
              className="inline-flex min-h-[44px] max-w-[78px] cursor-pointer items-center gap-1 rounded-full border border-ink/12 bg-white/75 px-2 py-2 text-xs font-semibold text-ink transition-colors hover:bg-white sm:max-w-[220px] sm:gap-1.5 sm:px-3 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-ink" strokeWidth={1.5} />
              <span className="truncate">{locationLabel}</span>
            </button>

            {/* Settings / Initials Avatar Chip */}
            <button
              type="button"
              data-testid="header-settings-trigger"
              onClick={() => setSettingsOpen(true)}
              aria-label={t.settings.triggerAria}
              aria-expanded={settingsOpen}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-white/80 pr-3 pl-1.5 py-1 text-xs font-bold text-ink transition-colors hover:bg-white sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {userInitials ? (
                <span
                  data-testid="header-user-avatar"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/20 bg-blue text-xs font-extrabold tracking-tight text-ink"
                >
                  {userInitials}
                </span>
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/15 bg-blue-soft">
                  <Settings className="h-3.5 w-3.5 text-ink" strokeWidth={1.6} />
                </span>
              )}
              <span>{locale === "hi" ? t.lang.shortHi : t.lang.shortEn}</span>
            </button>

            {/* Mobile More Sheet Trigger */}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label={t.nav.more}
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white/75 text-ink transition-colors hover:bg-white lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <LayoutGrid className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </Glass>

        {/* Mobile SeasonChip */}
        <div className="mt-1.5 flex justify-center md:hidden">
          <SeasonChip compact />
        </div>
      </header>

      {locationOpen && (
        <LocationSheet open={locationOpen} onOpenChange={setLocationOpen} />
      )}
      {moreOpen && (
        <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} />
      )}
      {settingsOpen && (
        <SettingsMenu open={settingsOpen} onOpenChange={setSettingsOpen} />
      )}
    </>
  );
}
