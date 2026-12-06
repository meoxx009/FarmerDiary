import Fuse from "fuse.js";

export interface SearchableItemBase {
  value: string;
  label: string;
  secondaryLabel?: string;
  aliases?: ReadonlyArray<string>;
  category?: string;
  inSeason?: boolean;
}

/**
 * Normalizes English, Hinglish, and Devanagari text for forgiving search:
 * lowercases, strips Latin diacritics, folds chandrabindu->anusvara & strips nukta.
 */
export function normalizeSearchText(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/\u0901/g, "\u0902")
    .replace(/\u093C/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .trim()
    .toLowerCase();
}

export interface SearchRankResult<T extends SearchableItemBase> {
  item: T;
  tier: "exact" | "prefix" | "substring" | "fuzzy";
  score: number;
}

function getAllSearchStrings(item: SearchableItemBase): string[] {
  const strings = [item.label];
  if (item.secondaryLabel) strings.push(item.secondaryLabel);
  if (item.aliases) strings.push(...item.aliases);
  return strings.map(normalizeSearchText).filter(Boolean);
}

/**
 * Searches and ranks items strictly by:
 * exact > prefix > substring > fuzzy (Fuse.js, low threshold).
 */
export function searchAndRankItems<T extends SearchableItemBase>(
  items: ReadonlyArray<T>,
  rawQuery: string
): ReadonlyArray<T> {
  const q = normalizeSearchText(rawQuery);
  if (!q) return items;

  const exactMatches: T[] = [];
  const prefixMatches: T[] = [];
  const substringMatches: T[] = [];
  const remaining: Array<T & { _normKeys: string }> = [];

  for (const item of items) {
    const keys = getAllSearchStrings(item);
    if (keys.some((k) => k === q)) {
      exactMatches.push(item);
      continue;
    }
    if (keys.some((k) => k.startsWith(q) || k.split(/\s+/).some((w) => w.startsWith(q)))) {
      prefixMatches.push(item);
      continue;
    }
    if (keys.some((k) => k.includes(q))) {
      substringMatches.push(item);
      continue;
    }
    remaining.push({ ...item, _normKeys: keys.join(" ") });
  }

  let fuzzyMatches: T[] = [];
  if (remaining.length > 0 && q.length >= 2) {
    const fuse = new Fuse(remaining, {
      keys: ["_normKeys"],
      threshold: 0.35,
      ignoreLocation: true,
      minMatchCharLength: 2,
    });
    fuzzyMatches = fuse.search(q).map((hit) => {
      const clean = { ...hit.item };
      delete (clean as { _normKeys?: string })._normKeys;
      return clean as T;
    });
  }

  return [...exactMatches, ...prefixMatches, ...substringMatches, ...fuzzyMatches];
}

export interface HighlightPart {
  text: string;
  match: boolean;
}

/**
 * Splits a display label into normal and matched highlight spans.
 */
export function getHighlightParts(
  text: string,
  rawQuery: string
): ReadonlyArray<HighlightPart> {
  const q = rawQuery.trim();
  if (!q) return [{ text, match: false }];

  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const idx = lowerText.indexOf(lowerQ);
  if (idx < 0) return [{ text, match: false }];

  const parts: HighlightPart[] = [];
  if (idx > 0) parts.push({ text: text.slice(0, idx), match: false });
  parts.push({ text: text.slice(idx, idx + q.length), match: true });
  if (idx + q.length < text.length) {
    parts.push({ text: text.slice(idx + q.length), match: false });
  }
  return parts;
}
