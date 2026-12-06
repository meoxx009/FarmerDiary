"use client";

import * as React from "react";
import { getDictionary, type Locale, type TranslationDictionary } from "@/i18n";
import { useAppStore } from "@/stores/app-store";

const LOCALE_COOKIE = "fd_locale";

function readLocaleCookie(): Locale | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${LOCALE_COOKIE}=`));
  const val = match?.split("=")[1];
  return val === "hi" || val === "en" ? val : null;
}

function writeLocaleCookie(locale: Locale): void {
  if (typeof document === "undefined") return;
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; SameSite=Lax`;
}

export interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: TranslationDictionary;
}

const I18nContext = React.createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);

  React.useEffect(() => {
    const cookieLocale = readLocaleCookie();
    if (cookieLocale && cookieLocale !== language) {
      setLanguage(cookieLocale);
      return;
    }
    writeLocaleCookie(language);
    document.documentElement.lang = language;
  }, [language, setLanguage]);

  const setLocale = React.useCallback(
    (next: Locale) => {
      writeLocaleCookie(next);
      document.documentElement.lang = next;
      setLanguage(next);
    },
    [setLanguage]
  );

  const toggleLocale = React.useCallback(() => {
    const next: Locale = language === "hi" ? "en" : "hi";
    setLocale(next);
  }, [language, setLocale]);

  const t = React.useMemo(() => getDictionary(language), [language]);

  const value = React.useMemo<I18nContextValue>(
    () => ({ locale: language, setLocale, toggleLocale, t }),
    [language, setLocale, toggleLocale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = React.useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return ctx;
}
