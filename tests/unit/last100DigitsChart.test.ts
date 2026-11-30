import { describe, expect, it } from 'vitest';
import { computeLast100DigitDistribution } from '../../src/components/charts/Last100DigitsBarChart';
import type { TickRecord } from '../../src/types/market';
import type { Digit } from '../../src/types/quant';

function makeTick(index: number, digit: Digit, invalid = false): TickRecord {
  return {
    id: `tick-${index}`,
    symbol: 'R_100',
    numericQuote: 100 + digit * 0.01,
    rawQuote: `100.0${digit}`,
    decimalPlaces: 2,
    lastDigit: invalid ? null : digit,
    epoch: 1_700_000_000 + index,
    receivedAt: 1_700_000_000_000 + index * 1000,
    source: 'LIVE',
    precisionStatus: invalid ? 'INVALID' : 'EXACT',
  };
}

describe('Last 100 Digits Frequency Distribution', () => {
  it('returns empty summary when no valid ticks are buffered', () => {
    const res = computeLast100DigitDistribution([]);
    expect(res.sampleCount).toBe(0);
    expect(res.latestDigit).toBeNull();
    expect(res.hottestDigit).toBeNull();
    expect(res.coldestDigit).toBeNull();
    expect(res.data).toHaveLength(10);
  });

  it('slices strictly the last 100 valid digits and computes accurate counts and percentages', () => {
    // First 30 ticks are all digit 9 (should be excluded once >100 newer valid ticks exist)
    const oldTicks = Array.from({ length: 30 }, (_, i) => makeTick(i, 9));
    // Next 100 valid ticks: ten occurrences each of digits 0..8 (90) + ten of digit 7? Let's do exact:
    // 20x digit 3, 0x digit 1, and 10x each of 0,2,4,5,6,7,8,9 = 100 valid ticks, with an INVALID tick ignored
    const recentDigits: Digit[] = [
      ...Array<Digit>(20).fill(3),
      ...Array<Digit>(10).fill(0),
      ...Array<Digit>(10).fill(2),
      ...Array<Digit>(10).fill(4),
      ...Array<Digit>(10).fill(5),
      ...Array<Digit>(10).fill(6),
      ...Array<Digit>(10).fill(7),
      ...Array<Digit>(10).fill(8),
      ...Array<Digit>(10).fill(9),
    ];
    const recentTicks = recentDigits.map((d, i) => makeTick(30 + i, d));
    const withInvalid = [
      ...oldTicks,
      ...recentTicks.slice(0, 50),
      makeTick(999, 1, true),
      ...recentTicks.slice(50),
    ];

    const summary = computeLast100DigitDistribution(withInvalid);

    expect(summary.sampleCount).toBe(100);
    expect(summary.latestDigit).toBe(9);
    expect(summary.hottestDigit).toBe(3);
    expect(summary.coldestDigit).toBe(1);

    const d3 = summary.data.find((d) => d.digitValue === 3)!;
    const d1 = summary.data.find((d) => d.digitValue === 1)!;
    const d9 = summary.data.find((d) => d.digitValue === 9)!;

    expect(d3.count).toBe(20);
    expect(d3.percentage).toBe(20);
    expect(d3.deviation).toBe(10);
    expect(d3.isHot).toBe(true);

    expect(d1.count).toBe(0);
    expect(d1.percentage).toBe(0);
    expect(d1.isCold).toBe(true);

    expect(d9.count).toBe(10);
    expect(d9.isLatest).toBe(true);
  });
});
