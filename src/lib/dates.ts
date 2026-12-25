import { toBanglaDigits } from "./digits";

/** Returns today's date (YYYY-MM-DD) in Asia/Dhaka timezone. */
export function todayDhaka(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

/** Adds `days` to a YYYY-MM-DD date string. */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Formats YYYY-MM-DD for display in bn or en. */
export function formatDateLabel(dateStr: string, lang: "bn" | "en"): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const text = new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
  return text;
}

/** Formats integer BDT price (e.g. 12000 -> "১২,০০০ টাকা" / "BDT 12,000"). */
export function formatBdt(amount: number, lang: "bn" | "en"): string {
  const formatted = new Intl.NumberFormat("en-IN").format(amount);
  if (lang === "bn") {
    return `${toBanglaDigits(formatted)} টাকা`;
  }
  return `BDT ${formatted}`;
}

/** Formats HH:MM:SS -> HH:MM */
export function formatTimeShort(timeStr: string | null, lang: "bn" | "en"): string {
  if (!timeStr) return "";
  const hhmm = timeStr.slice(0, 5);
  return lang === "bn" ? toBanglaDigits(hhmm) : hhmm;
}

/**
 * Mirrors SQL `public.contains_phone_number(text)`.
 * Detects Bangladeshi mobile numbers in Bangla or English digits, with spaces/dashes/dots/parens/+.
 */
export function containsPhoneNumber(text: string): boolean {
  if (!text || !text.trim()) return false;
  const ascii = text.replace(/[০-৯]/g, (ch) =>
    String("০১২৩৪৫৬৭৮৯".indexOf(ch))
  );
  const compact = ascii.replace(/[\s\-().+]+/g, "");
  return /(88)?0?1[3-9][0-9]{8}/.test(compact);
}
