import { describe, expect, it } from 'vitest';
import {
  extractLastDigit,
  normalizeNumericToPlainString,
  pipStepToDecimalPlaces,
} from '../../src/engines/digitExtractor';

describe('Precision-Correct Digit Extraction Engine', () => {
  it('extracts exact required reference examples at 2 decimal places', () => {
    expect(extractLastDigit('1234.56', 2).lastDigit).toBe(6);
    expect(extractLastDigit('9876.30', 2).lastDigit).toBe(0);
    expect(extractLastDigit(9876.3, 2).lastDigit).toBe(0);
    expect(extractLastDigit('4321.50', 2).lastDigit).toBe(0);
    expect(extractLastDigit(4321.5, 2).lastDigit).toBe(0);
    expect(extractLastDigit('123.45', 2).lastDigit).toBe(5);
    expect(extractLastDigit('1000.00', 2).lastDigit).toBe(0);
    expect(extractLastDigit(1000, 2).lastDigit).toBe(0);
  });

  it('preserves precision across 3 and 4 decimal places without float drift', () => {
    expect(extractLastDigit(6412.125, 3).lastDigit).toBe(5);
    expect(extractLastDigit(6412.12, 3).lastDigit).toBe(0);
    expect(extractLastDigit(194.5123, 4).lastDigit).toBe(3);
    expect(extractLastDigit(194.51, 4).lastDigit).toBe(0);
    expect(extractLastDigit(1.5e-4, 5).lastDigit).toBe(5);
    expect(normalizeNumericToPlainString(1e-5)).toBe('0.00001');
  });

  it('converts pip_size step values to decimal places accurately', () => {
    expect(pipStepToDecimalPlaces(0.01)).toBe(2);
    expect(pipStepToDecimalPlaces(0.001)).toBe(3);
    expect(pipStepToDecimalPlaces(0.0001)).toBe(4);
    expect(pipStepToDecimalPlaces(1)).toBe(0);
    expect(pipStepToDecimalPlaces(null)).toBeNull();
  });

  it('rejects invalid prices and missing metadata without silently guessing', () => {
    const missingMeta = extractLastDigit('123.45', null);
    expect(missingMeta.lastDigit).toBeNull();
    expect(missingMeta.precisionStatus).toBe('INVALID');

    const badString = extractLastDigit('not-a-price', 2);
    expect(badString.lastDigit).toBeNull();
    expect(badString.precisionStatus).toBe('INVALID');

    const nanVal = extractLastDigit(Number.NaN, 2);
    expect(nanVal.lastDigit).toBeNull();
    expect(nanVal.precisionStatus).toBe('INVALID');

    const infVal = extractLastDigit(Number.POSITIVE_INFINITY, 2);
    expect(infVal.lastDigit).toBeNull();
    expect(infVal.precisionStatus).toBe('INVALID');
  });

  it('marks fallback precision explicitly when requested', () => {
    const res = extractLastDigit(428.5, 2, { isFallbackPrecision: true });
    expect(res.lastDigit).toBe(0);
    expect(res.precisionStatus).toBe('FALLBACK_WARNING');
    expect(res.precisionWarning).toBeTruthy();
  });
});
