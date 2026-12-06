"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Locale } from "@/i18n/types";
import { resolveCropId } from "@/lib/data/crops";
import { setOnboardingCookie } from "@/lib/auth/demo-session";

export interface ConsentFlags {
  location: boolean;
  photo: boolean;
}

export interface GeoLocationCoords {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export interface AppStoreState {
  language: Locale;
  state: string;
  district: string;
  geoLocation: GeoLocationCoords | null;
  crop: string;
  consentFlags: ConsentFlags;
  demoMode: boolean;
  sidebarCollapsed: boolean;
  onboardingCompleted: boolean;
  locationSkipped: boolean;
  liteVisuals: boolean;
  liteVisualsAutoDetected: boolean;
  profitCityBMode: "compare" | "none";
  profitCityBState: string;
  profitCityBDistrict: string;
  setLanguage: (language: Locale) => void;
  toggleLanguage: () => void;
  setLocation: (state: string, district: string) => void;
  setGeoLocation: (geoLocation: GeoLocationCoords) => void;
  clearLocation: () => void;
  setCrop: (crop: string) => void;
  setConsentFlag: (key: keyof ConsentFlags, value: boolean) => void;
  setDemoMode: (value: boolean) => void;
  toggleSidebarCollapsed: () => void;
  setLiteVisuals: (value: boolean, isAuto?: boolean) => void;
  setProfitCityBMode: (mode: "compare" | "none") => void;
  setProfitCityBLocation: (state: string, district: string) => void;
  completeOnboarding: (skippedLocation?: boolean) => void;
  resetAll: () => void;
}

export const useAppStore = create<AppStoreState>()(
  persist(
    (set) => ({
      language: "hi",
      state: "",
      district: "",
      geoLocation: null,
      crop: "wheat",
      consentFlags: {
        location: false,
        photo: false,
      },
      demoMode:
        typeof process !== "undefined"
          ? process.env?.NEXT_PUBLIC_DATA_MODE !== "live"
          : true,
      sidebarCollapsed: false,
      onboardingCompleted: false,
      locationSkipped: false,
      liteVisuals: false,
      liteVisualsAutoDetected: false,
      profitCityBMode: "compare",
      profitCityBState: "",
      profitCityBDistrict: "",
      setLanguage: (language) => set({ language }),
      toggleLanguage: () =>
        set((s) => ({ language: s.language === "hi" ? "en" : "hi" })),
      setLocation: (state, district) =>
        set({ state, district, locationSkipped: false }),
      setGeoLocation: (geoLocation) =>
        set((s) => ({
          geoLocation,
          locationSkipped: false,
          consentFlags: { ...s.consentFlags, location: true },
        })),
      clearLocation: () =>
        set((s) => ({
          state: "",
          district: "",
          geoLocation: null,
          consentFlags: { ...s.consentFlags, location: false },
        })),
      setCrop: (crop) => set({ crop: resolveCropId(crop) }),
      setConsentFlag: (key, value) =>
        set((s) => ({
          consentFlags: { ...s.consentFlags, [key]: value },
        })),
      setDemoMode: (demoMode) => set({ demoMode }),
      toggleSidebarCollapsed: () =>
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setLiteVisuals: (liteVisuals, isAuto = false) =>
        set({
          liteVisuals,
          ...(isAuto ? { liteVisualsAutoDetected: true } : { liteVisualsAutoDetected: true }),
        }),
      setProfitCityBMode: (profitCityBMode) => set({ profitCityBMode }),
      setProfitCityBLocation: (profitCityBState, profitCityBDistrict) =>
        set({ profitCityBState, profitCityBDistrict }),
      completeOnboarding: (skippedLocation = false) => {
        setOnboardingCookie(true);
        set({
          onboardingCompleted: true,
          locationSkipped: skippedLocation,
        });
      },
      resetAll: () => {
        setOnboardingCookie(false);
        set({
          language: "hi",
          state: "",
          district: "",
          geoLocation: null,
          crop: "wheat",
          consentFlags: {
            location: false,
            photo: false,
          },
          sidebarCollapsed: false,
          onboardingCompleted: false,
          locationSkipped: false,
          liteVisuals: false,
          liteVisualsAutoDetected: false,
          profitCityBMode: "compare",
          profitCityBState: "",
          profitCityBDistrict: "",
        });
      },
    }),
    {
      name: "farmerdiary-app-store",
      version: 3,
      migrate: (persistedState: unknown) => {
        if (typeof persistedState === "object" && persistedState !== null) {
          const st = persistedState as {
            crop?: unknown;
            geoLocation?: unknown;
            profitCityBMode?: unknown;
            profitCityBState?: unknown;
            profitCityBDistrict?: unknown;
          };
          const rawGeo = st.geoLocation as Partial<GeoLocationCoords> | null | undefined;
          const validGeo =
            rawGeo &&
            typeof rawGeo === "object" &&
            typeof rawGeo.latitude === "number" &&
            typeof rawGeo.longitude === "number" &&
            typeof rawGeo.accuracy === "number" &&
            typeof rawGeo.timestamp === "number"
              ? {
                  latitude: rawGeo.latitude,
                  longitude: rawGeo.longitude,
                  accuracy: rawGeo.accuracy,
                  timestamp: rawGeo.timestamp,
                }
              : null;
          return {
            ...(persistedState as Record<string, unknown>),
            geoLocation: validGeo,
            crop:
              typeof st.crop === "string" ? resolveCropId(st.crop) : "wheat",
            profitCityBMode:
              st.profitCityBMode === "none" ? "none" : "compare",
            profitCityBState:
              typeof st.profitCityBState === "string" ? st.profitCityBState : "",
            profitCityBDistrict:
              typeof st.profitCityBDistrict === "string"
                ? st.profitCityBDistrict
                : "",
          };
        }
        return persistedState as AppStoreState;
      },
    }
  )
);
