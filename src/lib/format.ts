import type { Locale } from "@/i18n/types";

/**
 * Formats a rupee amount rounded to the nearest whole rupee for display.
 * Uses explicit `-₹N` for negative amounts so loss receipts stay clear.
 */
export function formatInr(amount: number, locale: Locale = "en"): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    maximumFractionDigits: 0,
  }).format(abs);
  return rounded < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatLastUpdatedTime(
  isoTimestamp: string,
  locale: Locale = "en"
): string {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(d);
}
