import enJson from "./en.json";
import hiJson from "./hi.json";
import type { Locale, TranslationDictionary } from "./types";

const hi: TranslationDictionary = hiJson;
const en: TranslationDictionary = enJson;

const dictionaries: Record<Locale, TranslationDictionary> = {
  hi,
  en,
};

export function getDictionary(locale: Locale): TranslationDictionary {
  return dictionaries[locale];
}

export type { Locale, TranslationDictionary };
