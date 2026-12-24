/**
 * Exact fixed-precision decimal math for EGP (P04 / NFR-016 / OQ-36).
 * Uses BigInt scaled integer arithmetic — ZERO IEEE-754 floating-point drift.
 */

import { normalizeDigits, roundHalfUp2 } from './normalize.ts';

const MAX_CENTS = 99999999999999n; // 999,999,999,999.99

/** Parses a decimal string into integer cents (ROUND_HALF_UP to 2 decimals) or null if invalid/non-finite. */
export function parseEgpToCents(raw: string | number | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return null;
  const rounded = roundHalfUp2(raw);
  if (rounded === null) return null;
  const neg = rounded.startsWith('-');
  const [intStr, fracStr] = rounded.replace('-', '').split('.');
  const cents = BigInt(intStr) * 100n + BigInt(fracStr);
  if (cents > MAX_CENTS) return null;
  return neg && cents !== 0n ? -cents : cents;
}

/** Converts integer cents back to exact "1234.56" string. */
export function centsToEgpString(cents: bigint): string {
  const neg = cents < 0n ? '-' : '';
  const abs = cents < 0n ? -cents : cents;
  const intPart = abs / 100n;
  const fracPart = (abs % 100n).toString().padStart(2, '0');
  return `${neg}${intPart.toString()}.${fracPart}`;
}

/** Exact addition/subtraction/comparison helpers in EGP cents. */
export function addEgp(a: string | number, b: string | number): string | null {
  const ca = parseEgpToCents(a);
  const cb = parseEgpToCents(b);
  if (ca === null || cb === null) return null;
  return centsToEgpString(ca + cb);
}

export function subtractEgp(a: string | number, b: string | number): string | null {
  const ca = parseEgpToCents(a);
  const cb = parseEgpToCents(b);
  if (ca === null || cb === null) return null;
  return centsToEgpString(ca - cb);
}

export function compareEgp(a: string | number, b: string | number): number | null {
  const ca = parseEgpToCents(a);
  const cb = parseEgpToCents(b);
  if (ca === null || cb === null) return null;
  return ca < cb ? -1 : ca > cb ? 1 : 0;
}

/**
 * Multiplies arbitrary-precision quantity x unit_price (OQ-36)
 * using exact BigInt string scaling BEFORE rounding ROUND_HALF_UP to 2 decimals.
 * Example: qty "3" * unit_price "33.335" -> "100.005" -> "100.01"
 */
export function multiplyQtyUnitPriceEgp(qtyRaw: string | number, priceRaw: string | number): string | null {
  const parseExact = (val: string | number): { digits: bigint; scale: number } | null => {
    const clean = normalizeDigits(String(val)).trim().replace(/,/g, '');
    if (!clean) return null;
    const match = clean.match(/^(\d+)(?:\.(\d+))?$/);
    if (!match) return null;
    const intPart = match[1];
    const fracPart = match[2] ?? '';
    return {
      digits: BigInt(intPart + fracPart),
      scale: fracPart.length,
    };
  };

  const q = parseExact(qtyRaw);
  const p = parseExact(priceRaw);
  if (!q || !p) return null;

  const product = q.digits * p.digits;
  const totalScale = q.scale + p.scale;

  if (totalScale <= 2) {
    const scaled = product * 10n ** BigInt(2 - totalScale);
    if (scaled > MAX_CENTS) return null;
    return centsToEgpString(scaled);
  }

  const dropDigits = totalScale - 2;
  const divisor = 10n ** BigInt(dropDigits);
  const half = divisor / 2n;
  const quotient = product / divisor;
  const remainder = product % divisor;
  const roundedCents = remainder >= half ? quotient + 1n : quotient;

  if (roundedCents > MAX_CENTS) return null;
  return centsToEgpString(roundedCents);
}

/** Generates a unique idempotency key for safe double-tap & network retry protection. */
export function createIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}:${rand}`;
}

/** Checks that a decimal quantity/amount string is finite and positive. */
export function isPositiveFiniteDecimal(raw: string | number | null | undefined): boolean {
  if (raw === null || raw === undefined) return false;
  const clean = normalizeDigits(String(raw)).trim().replace(/,/g, '');
  if (!clean || !/^\d+(?:\.\d+)?$/.test(clean)) return false;
  return !/^0+(?:\.0+)?$/.test(clean);
}
