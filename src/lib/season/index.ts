import seasonsRaw from "@/config/seasons.json";
import cropsCuratedRaw from "@/data/crops.curated.json";
import type { SeasonType } from "@/lib/types";

export type SeasonId = SeasonType;

export interface SeasonConfig {
  id: SeasonId;
  nameEn: string;
  nameHi: string;
  start: string;
  end: string;
  sowingNote: string;
  harvestNote: string;
  source: string;
  verified: boolean;
  todo?: string;
}

export interface IstDateParts {
  iso: string;
  year: number;
  month: number;
  day: number;
}

export const SEASONS: ReadonlyArray<SeasonConfig> =
  seasonsRaw as ReadonlyArray<SeasonConfig>;

const IST_TIMEZONE = "Asia/Kolkata";
const MS_PER_DAY = 86_400_000;

const NEXT_SEASON_MAP: Record<SeasonId, SeasonId> = {
  rabi: "zaid",
  zaid: "kharif",
  kharif: "rabi",
};

const SEASON_BY_ID = new Map<SeasonId, SeasonConfig>(
  SEASONS.map((s) => [s.id, s])
);

function getSeasonConfig(id: SeasonId): SeasonConfig {
  return SEASON_BY_ID.get(id) ?? SEASONS[0];
}

function isValidIsoDate(iso: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() + 1 === month &&
    check.getUTCDate() === day
  );
}

/**
 * Formats any Date (using Intl in Asia/Kolkata, never local machine offset) or ISO YYYY-MM-DD
 * into validated IST calendar parts.
 */
export function parseDateInIST(input: Date | string = new Date()): IstDateParts {
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (isValidIsoDate(trimmed)) {
      const [yStr, mStr, dStr] = trimmed.split("-");
      return {
        iso: trimmed,
        year: Number(yStr),
        month: Number(mStr),
        day: Number(dStr),
      };
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parseDateInIST(parsed);
    }
    return parseDateInIST(new Date());
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(input);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return { iso, year, month, day };
}

/**
 * Returns today's date as YYYY-MM-DD in Asia/Kolkata.
 * Supports ?today=YYYY-MM-DD override strictly when NODE_ENV !== "production".
 */
export function getToday(options?: {
  now?: Date;
  search?: string;
  nodeEnv?: string;
}): string {
  const env = options?.nodeEnv ?? process.env.NODE_ENV;
  if (env !== "production") {
    const rawSearch =
      options?.search !== undefined
        ? options.search
        : typeof window !== "undefined"
          ? window.location.search
          : "";
    if (rawSearch) {
      const params = new URLSearchParams(rawSearch);
      const override = params.get("today")?.trim();
      if (override && isValidIsoDate(override)) {
        return override;
      }
    }
  }

  return parseDateInIST(options?.now ?? new Date()).iso;
}

function toMmDdNumber(mmdd: string): number {
  const [m, d] = mmdd.split("-").map(Number);
  return m * 100 + d;
}

/**
 * Returns the active agricultural season for the given date (handles wrap-around Rabi window).
 */
export function getSeasonFor(date: Date | string = getToday()): SeasonConfig {
  const { month, day } = parseDateInIST(date);
  const mmdd = month * 100 + day;

  for (const season of SEASONS) {
    const startVal = toMmDdNumber(season.start);
    const endVal = toMmDdNumber(season.end);
    if (startVal <= endVal) {
      if (mmdd >= startVal && mmdd <= endVal) return season;
    } else {
      // Wrap-around window crossing Dec -> Jan (Rabi: Nov 1 to Mar 31)
      if (mmdd >= startVal || mmdd <= endVal) return season;
    }
  }

  return getSeasonConfig("rabi");
}

/**
 * Returns the upcoming season immediately following the season for `date`.
 */
export function getNextSeason(date: Date | string = getToday()): SeasonConfig {
  const current = getSeasonFor(date);
  return getSeasonConfig(NEXT_SEASON_MAP[current.id]);
}

/**
 * Returns the YYYY-MM-DD start date of the upcoming next season.
 */
export function getNextSeasonStartDate(date: Date | string = getToday()): string {
  const { year, month } = parseDateInIST(date);
  const next = getNextSeason(date);
  const [nextMonth, nextDay] = next.start.split("-").map(Number);
  // If we are in Nov or Dec (Rabi start), next season (Zaid, 04-01) starts in year + 1.
  const targetYear = nextMonth < month ? year + 1 : year;
  return `${String(targetYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}`;
}

/**
 * Computes exact whole calendar days from `fromIso` to `toIso` in IST.
 */
export function daysBetweenIsoDates(fromIso: string, toIso: string): number {
  const from = parseDateInIST(fromIso);
  const to = parseDateInIST(toIso);
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.max(0, Math.round((toUtc - fromUtc) / MS_PER_DAY));
}

/**
 * Computes exact calendar days until the next season starts.
 */
export function daysUntilNextSeason(date: Date | string = getToday()): number {
  const current = parseDateInIST(date);
  const nextStart = parseDateInIST(getNextSeasonStartDate(current.iso));
  const currentUtc = Date.UTC(current.year, current.month - 1, current.day);
  const nextUtc = Date.UTC(nextStart.year, nextStart.month - 1, nextStart.day);
  return Math.max(0, Math.round((nextUtc - currentUtc) / MS_PER_DAY));
}

/**
 * Computes the year span string for a season on a reference date.
 * Rabi spans two calendar years (e.g. Nov/Dec 2025 -> "2025-26", Feb/Mar 2026 -> "2025-26").
 */
export function getSeasonYearSpan(
  seasonInput: SeasonId | SeasonConfig,
  date: Date | string = getToday()
): string {
  const seasonId =
    typeof seasonInput === "string" ? seasonInput : seasonInput.id;
  const { year, month } = parseDateInIST(date);

  if (seasonId === "rabi") {
    const startYear = month <= 3 ? year - 1 : year;
    const endTwoDigits = String((startYear + 1) % 100).padStart(2, "0");
    return `${startYear}-${endTwoDigits}`;
  }

  if (seasonId === "zaid" && month >= 11) {
    return String(year + 1);
  }

  return String(year);
}

/**
 * Returns formatted season label such as "Rabi 2025-26" or "Kharif 2026" (localized if "hi").
 */
export function getSeasonLabel(
  seasonInput: SeasonId | SeasonConfig,
  date: Date | string = getToday(),
  locale: "en" | "hi" = "en"
): string {
  const season =
    typeof seasonInput === "string"
      ? getSeasonConfig(seasonInput)
      : seasonInput;
  const name = locale === "hi" ? season.nameHi : season.nameEn;
  const span = getSeasonYearSpan(season.id, date);
  return `${name} ${span}`;
}

/**
 * Formats an IST date string cleanly via Intl.DateTimeFormat for "hi-IN" or "en-IN".
 */
export function formatDateForLocale(
  date: Date | string,
  locale: "hi" | "en",
  variant: "full" | "short" = "full"
): string {
  const { year, month, day } = parseDateInIST(date);
  // Noon IST (06:30 UTC) avoids any UTC/IST date boundary drift during formatting.
  const utcNoonIst = new Date(Date.UTC(year, month - 1, day, 6, 30, 0));
  const intlLocale = locale === "hi" ? "hi-IN" : "en-IN";
  return new Intl.DateTimeFormat(intlLocale, {
    timeZone: IST_TIMEZONE,
    day: "numeric",
    month: "short",
    ...(variant === "full" ? { year: "numeric" } : {}),
  }).format(utcNoonIst);
}

/**
 * Returns milliseconds remaining until the next midnight in Asia/Kolkata (plus a 5s buffer).
 */
export function getMsUntilNextIstMidnight(now: Date = new Date()): number {
  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(timeParts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(timeParts.find((p) => p.type === "minute")?.value ?? "0");
  const second = Number(timeParts.find((p) => p.type === "second")?.value ?? "0");

  const elapsedSeconds = hour * 3600 + minute * 60 + second;
  const remainingSeconds = Math.max(5, 86_400 - elapsedSeconds + 5);
  return remainingSeconds * 1000;
}

/**
 * Returns curated crop IDs whose typical growing seasons match `season`
 * (defaults to today's active season in Asia/Kolkata).
 */
export function getCropsInSeason(
  season: SeasonId = getSeasonFor(getToday()).id
): ReadonlyArray<string> {
  const list = cropsCuratedRaw as ReadonlyArray<{
    id: string;
    seasons?: ReadonlyArray<SeasonId>;
  }>;
  return list
    .filter((crop) => Array.isArray(crop.seasons) && crop.seasons.includes(season))
    .map((crop) => crop.id);
}
