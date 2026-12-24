const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Convert Bangla digits (০-৯) to ASCII digits (0-9). */
export function toAsciiDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => String(BN_DIGITS.indexOf(ch)));
}

/** Convert ASCII digits (0-9) to Bangla digits (০-৯). */
export function toBanglaDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

/**
 * Normalize a Bangladeshi mobile number (accepts Bangla or English digits).
 * Accepts: 01XXXXXXXXX, 8801XXXXXXXXX, +8801XXXXXXXXX
 * Returns E.164 (+8801XXXXXXXXX) or null if invalid.
 */
export function normalizeBdPhone(raw: string): string | null {
  const cleaned = toAsciiDigits(raw).replace(/[\s\-()]/g, "");
  let national = "";

  if (/^\+8801[3-9]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^01[3-9]\d{8}$/.test(cleaned)) {
    national = cleaned;
    return `+88${national}`;
  }
  return null;
}

/** Normalize a 6-digit OTP code (accepts Bangla or English digits). */
export function normalizeOtp(raw: string): string {
  return toAsciiDigits(raw).replace(/\D/g, "").slice(0, 6);
}
