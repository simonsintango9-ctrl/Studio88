import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIGNAL_THRESHOLDS,
  DEFAULT_SIGNAL_WEIGHTS,
} from '../../src/config/defaults';
import { analyzeDigitFrequencies } from '../../src/engines/frequencyEngine';
import { analyzeSequentialPatterns } from '../../src/engines/patternEngine';
import { runMatchesPredictionEngine } from '../../src/engines/predictionEngine';
import { generateAnalyticalSignal } from '../../src/engines/signalEngine';
import {
  computeAutoPatternSummary,
  evaluateDashboardStrategy,
  type DashboardStrategyId,
} from '../../src/engines/strategyDashboardEngine';
import { useSettingsStore } from '../../src/stores/useSettingsStore';
import type { TickRecord } from '../../src/types/market';
import type { Digit } from '../../src/types/quant';

function makeTicks(digits: Digit[]): TickRecord[] {
  let price = 1200.0;
  return digits.map((d, i) => {
    price += i % 2 === 0 ? 0.15 : -0.11;
    const prefix = price.toFixed(1);
    const rawQuote = `${prefix}${d}`;
    return {
      id: `tick-${i}`,
      symbol: '1HZ10V',
      numericQuote: Number(rawQuote),
      rawQuote,
      decimalPlaces: 2,
      epoch: 1700000000 + i,
      receivedAt: Date.now(),
      lastDigit: d,
      precisionStatus: 'EXACT',
      source: 'SIMULATION',
    };
  });
}

describe('strategyDashboardEngine', () => {
  it('computes 4 Auto Pattern cards and evaluates all 8 dashboard strategies', () => {
    // 500 ticks with a genuine 38% stationary bias toward digit 8
    let state = 987654321;
    const digits: Digit[] = Array.from({ length: 500 }, () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      const u = state / 4294967296;
      if (u < 0.38) return 8;
      state = (state * 1664525 + 1013904223) >>> 0;
      return Math.floor((state / 4294967296) * 10) as Digit;
    });
    const ticks = makeTicks(digits);
    const frequency = analyzeDigitFrequencies(digits, '1HZ10V', 500);
    const patterns = analyzeSequentialPatterns(digits, 500);
    const prediction = runMatchesPredictionEngine({
      symbol: '1HZ10V',
      digits,
      latestEpoch: ticks[ticks.length - 1].epoch,
      payoutMultiplier: 8.9,
      minSampleSize: 25,
      dataQualityRatio: 1,
      isStale: false,
    });
    const signal = generateAnalyticalSignal({
      symbol: '1HZ10V',
      digits,
      windowSize: 100,
      mode: 'MATCHES',
      targetDigit: 'AUTO_BEST',
      weights: DEFAULT_SIGNAL_WEIGHTS,
      thresholds: {
        ...DEFAULT_SIGNAL_THRESHOLDS,
        minSampleSize: 25,
      },
      dataQualityRatio: 1,
      isStale: false,
      source: 'SIMULATION',
    });

    const autoPatterns = computeAutoPatternSummary(
      ticks,
      frequency,
      patterns,
      prediction,
    );
    expect(autoPatterns).toHaveLength(4);
    expect(autoPatterns.map((p) => p.id)).toEqual([
      'EVEN_ODD',
      'OVER_UNDER',
      'RISE_FALL',
      'MATCHES',
    ]);
    expect(autoPatterns[3].predictionLabel).toBe('8');

    const strategies: DashboardStrategyId[] = [
      'OVER_UNDER',
      'EVEN_ODD',
      'RISE_FALL',
      'MATCHES',
      'DIFFERS',
      'HIGH_LOW',
      'TOUCH_NO_TOUCH',
      'ASIAN_BARRIER',
    ];

    for (const strategy of strategies) {
      const res = evaluateDashboardStrategy({
        strategy,
        targetDigit: 'AUTO_BEST',
        ticks,
        digits,
        frequency,
        patterns,
        signal,
        prediction,
        minSampleSize: 25,
        isStale: false,
      });
      expect(res.strategy).toBe(strategy);
      expect(res.estimatedProbability).toBeGreaterThan(0);
      expect(res.estimatedProbability).toBeLessThan(1);
      expect(res.confidencePct).toBeGreaterThanOrEqual(0);
      expect(res.confidencePct).toBeLessThanOrEqual(100);
      expect(res.headline.length).toBeGreaterThan(0);
      expect(res.headline).not.toBe('NO TRADE');
    }

    const matchResult = evaluateDashboardStrategy({
      strategy: 'MATCHES',
      targetDigit: 8,
      ticks,
      digits,
      frequency,
      patterns,
      signal,
      prediction,
      minSampleSize: 25,
      isStale: false,
    });
    expect(matchResult.targetDigit).toBe(8);
    expect(matchResult.headline).toBe('MATCH 8');
    expect(matchResult.isActionableSignal).toBe(true);
    expect(matchResult.edgeTier).toBe('STRONG_EDGE');
  });

  it('resolves top ranked candidate headline with honest edgeTier on fresh uniform samples', () => {
    const digits: Digit[] = Array.from({ length: 200 }, (_, i) => (i % 10) as Digit);
    const ticks = makeTicks(digits);
    const frequency = analyzeDigitFrequencies(digits, '1HZ10V', 200);
    const patterns = analyzeSequentialPatterns(digits, 200);
    const prediction = runMatchesPredictionEngine({
      symbol: '1HZ10V',
      digits,
      latestEpoch: ticks[ticks.length - 1].epoch,
      payoutMultiplier: 8.9,
      minSampleSize: 50,
      dataQualityRatio: 1,
      isStale: false,
    });
    const signal = generateAnalyticalSignal({
      symbol: '1HZ10V',
      digits,
      windowSize: 200,
      mode: 'MATCHES',
      targetDigit: 'AUTO_BEST',
      weights: DEFAULT_SIGNAL_WEIGHTS,
      thresholds: DEFAULT_SIGNAL_THRESHOLDS,
      dataQualityRatio: 1,
      isStale: false,
      source: 'LIVE',
    });

    const matchRes = evaluateDashboardStrategy({
      strategy: 'MATCHES',
      targetDigit: 'AUTO_BEST',
      ticks,
      digits,
      frequency,
      patterns,
      signal,
      prediction,
      minSampleSize: 50,
      isStale: false,
    });

    expect(matchRes.headline).toMatch(/^MATCH \d$/);
    expect(matchRes.edgeTier).toBe('LOW_EDGE');
    expect(matchRes.isActionableSignal).toBe(false);
    expect(matchRes.statusLabel).not.toMatch(/Filtered Output/i);

    const parityRes = evaluateDashboardStrategy({
      strategy: 'EVEN_ODD',
      targetDigit: 'AUTO_BEST',
      ticks,
      digits,
      frequency,
      patterns,
      signal,
      prediction,
      minSampleSize: 50,
      isStale: false,
    });

    expect(['EVEN', 'ODD']).toContain(parityRes.headline);
    expect(parityRes.edgeTier).toBe('LOW_EDGE');
  });

  it('enforces NO TRADE when feed is stale or sample size is insufficient', () => {
    const digits: Digit[] = [1, 2, 3, 4, 5];
    const ticks = makeTicks(digits);
    const frequency = analyzeDigitFrequencies(digits, '1HZ10V', 25);
    const patterns = analyzeSequentialPatterns(digits, 25);
    const prediction = runMatchesPredictionEngine({
      symbol: '1HZ10V',
      digits,
      latestEpoch: ticks[ticks.length - 1].epoch,
      payoutMultiplier: 8.9,
      minSampleSize: 25,
      dataQualityRatio: 1,
      isStale: true,
    });
    const signal = generateAnalyticalSignal({
      symbol: '1HZ10V',
      digits,
      windowSize: 25,
      mode: 'DIFFERS',
      targetDigit: 3,
      weights: DEFAULT_SIGNAL_WEIGHTS,
      thresholds: {
        ...DEFAULT_SIGNAL_THRESHOLDS,
        minSampleSize: 25,
      },
      dataQualityRatio: 1,
      isStale: true,
      source: 'LIVE',
    });

    const res = evaluateDashboardStrategy({
      strategy: 'EVEN_ODD',
      targetDigit: 'AUTO_BEST',
      ticks,
      digits,
      frequency,
      patterns,
      signal,
      prediction,
      minSampleSize: 25,
      isStale: true,
    });

    expect(res.isActionableSignal).toBe(false);
    expect(res.edgeTier).toBe('NO_TRADE');
    expect(res.headline).toBe('NO TRADE');
  });

  it('switches themeMode cleanly between deep-space and high-contrast', () => {
    const store = useSettingsStore.getState();
    store.setThemeMode('deep-space');
    expect(useSettingsStore.getState().themeMode).toBe('deep-space');

    store.toggleThemeMode();
    expect(useSettingsStore.getState().themeMode).toBe('high-contrast');

    store.toggleThemeMode();
    expect(useSettingsStore.getState().themeMode).toBe('deep-space');
  });
});
