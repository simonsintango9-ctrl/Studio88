import type { Digit } from '../types/quant';

export interface DigitExtractionResult {
  formattedPrice: string | null;
  lastDigit: Digit | null;
  decimalPlaces: number | null;
  precisionStatus: 'EXACT' | 'FALLBACK_WARNING' | 'INVALID';
  precisionWarning?: string;
}

/**
 * Converts a decimal pip step (e.g., 0.01, 0.001, 0.0001, 1) from active_symbols
 * into an integer count of decimal places without floating-point arithmetic errors.
 */
export function pipStepToDecimalPlaces(pipStep: number | string | null | undefined): number | null {
  if (pipStep === null || pipStep === undefined) return null;
  const raw = typeof pipStep === 'number' ? normalizeNumericToPlainString(pipStep) : pipStep.trim();
  if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;

  const dotIdx = raw.indexOf('.');
  if (dotIdx === -1) {
    return 0;
  }
  const frac = raw.slice(dotIdx + 1).replace(/0+$/, '');
  return frac.length;
}

/**
 * Converts a finite JavaScript number (including scientific notation like 1e-5)
 * into a plain decimal string without trailing rounding drift.
 */
export function normalizeNumericToPlainString(value: number): string {
  if (!Number.isFinite(value)) return '';
  const str = String(value);
  if (!/[eE]/.test(str)) return str;

  const match = str.match(/^(-?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/);
  if (!match) return str;

  const sign = match[1];
  const intPart = match[2];
  const fracPart = match[3] || '';
  const exp = parseInt(match[4], 10);
  const digits = intPart + fracPart;
  const decimalPos = intPart.length + exp;

  if (decimalPos <= 0) {
    return `${sign}0.${'0'.repeat(Math.abs(decimalPos))}${digits}`;
  }
  if (decimalPos >= digits.length) {
    return `${sign}${digits}${'0'.repeat(decimalPos - digits.length)}`;
  }
  return `${sign}${digits.slice(0, decimalPos)}.${digits.slice(decimalPos)}`;
}

/**
 * Extracts the exact final decimal digit using string-safe decimal normalization.
 * Never uses floating-point multiplication (e.g. price * 100).
 *
 * Examples at decimalPlaces = 2:
 *  "1234.56" -> 6
 *  9876.3 / "9876.30" -> 0
 *  "4321.50" -> 0
 *  "123.45" -> 5
 *  "1000.00" -> 0
 */
export function extractLastDigit(
  rawQuote: string | number | null | undefined,
  decimalPlaces: number | null | undefined,
  options?: { isFallbackPrecision?: boolean },
): DigitExtractionResult {
  if (rawQuote === null || rawQuote === undefined) {
    return {
      formattedPrice: null,
      lastDigit: null,
      decimalPlaces: decimalPlaces ?? null,
      precisionStatus: 'INVALID',
      precisionWarning: 'Missing quote value.',
    };
  }

  let plainStr: string;
  if (typeof rawQuote === 'number') {
    if (!Number.isFinite(rawQuote)) {
      return {
        formattedPrice: null,
        lastDigit: null,
        decimalPlaces: decimalPlaces ?? null,
        precisionStatus: 'INVALID',
        precisionWarning: 'Non-finite numeric quote rejected.',
      };
    }
    plainStr = normalizeNumericToPlainString(rawQuote);
  } else {
    const trimmed = rawQuote.trim();
    if (!trimmed || !/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed)) {
      return {
        formattedPrice: null,
        lastDigit: null,
        decimalPlaces: decimalPlaces ?? null,
        precisionStatus: 'INVALID',
        precisionWarning: `Malformed price string: "${trimmed}".`,
      };
    }
    if (/[eE]/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) {
        return {
          formattedPrice: null,
          lastDigit: null,
          decimalPlaces: decimalPlaces ?? null,
          precisionStatus: 'INVALID',
          precisionWarning: `Non-finite scientific price string: "${trimmed}".`,
        };
      }
      plainStr = normalizeNumericToPlainString(parsed);
    } else {
      plainStr = trimmed;
    }
  }

  if (
    decimalPlaces === null ||
    decimalPlaces === undefined ||
    !Number.isInteger(decimalPlaces) ||
    decimalPlaces < 0 ||
    decimalPlaces > 12
  ) {
    return {
      formattedPrice: plainStr,
      lastDigit: null,
      decimalPlaces: null,
      precisionStatus: 'INVALID',
      precisionWarning:
        'Symbol precision metadata (pip_size) unavailable; trailing zeros cannot be verified safely.',
    };
  }

  const isNegative = plainStr.startsWith('-');
  const unsigned = isNegative ? plainStr.slice(1) : plainStr;
  const dotIdx = unsigned.indexOf('.');
  const intPart = dotIdx === -1 ? unsigned : unsigned.slice(0, dotIdx) || '0';
  const rawFracPart = dotIdx === -1 ? '' : unsigned.slice(dotIdx + 1);

  if (decimalPlaces === 0) {
    const lastChar = intPart[intPart.length - 1];
    const digit = Number(lastChar) as Digit;
    return {
      formattedPrice: `${isNegative ? '-' : ''}${intPart}`,
      lastDigit: digit,
      decimalPlaces: 0,
      precisionStatus: options?.isFallbackPrecision ? 'FALLBACK_WARNING' : 'EXACT',
      precisionWarning: options?.isFallbackPrecision
        ? 'Using fallback precision metadata from active_symbols.'
        : undefined,
    };
  }

  // Pad with trailing zeros to exact decimalPlaces, or take exact slice if longer
  let normalizedFrac: string;
  if (rawFracPart.length < decimalPlaces) {
    normalizedFrac = rawFracPart.padEnd(decimalPlaces, '0');
  } else if (rawFracPart.length === decimalPlaces) {
    normalizedFrac = rawFracPart;
  } else {
    // If API sends extra sub-pip digits beyond declared precision, truncate strictly to declared display precision
    normalizedFrac = rawFracPart.slice(0, decimalPlaces);
  }

  const formattedPrice = `${isNegative ? '-' : ''}${intPart}.${normalizedFrac}`;
  const lastChar = normalizedFrac[normalizedFrac.length - 1];
  const parsedDigit = Number(lastChar);

  if (!Number.isInteger(parsedDigit) || parsedDigit < 0 || parsedDigit > 9) {
    return {
      formattedPrice: null,
      lastDigit: null,
      decimalPlaces,
      precisionStatus: 'INVALID',
      precisionWarning: 'Extracted character is not a valid base-10 digit.',
    };
  }

  return {
    formattedPrice,
    lastDigit: parsedDigit as Digit,
    decimalPlaces,
    precisionStatus: options?.isFallbackPrecision ? 'FALLBACK_WARNING' : 'EXACT',
    precisionWarning: options?.isFallbackPrecision
      ? 'Using fallback precision metadata; live tick pip_size absent.'
      : undefined,
  };
}
