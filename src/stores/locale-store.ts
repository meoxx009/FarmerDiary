"use client";

import { useAppStore } from "./app-store";
import type { Locale } from "@/i18n/types";

export function useLocaleStore(): {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
} {
  const locale = useAppStore((s) => s.language);
  const setLocale = useAppStore((s) => s.setLanguage);
  const toggleLocale = useAppStore((s) => s.toggleLanguage);
  return { locale, setLocale, toggleLocale };
}
