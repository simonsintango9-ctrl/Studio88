import { describe, expect, it } from 'vitest';
import { DEFAULT_SIGNAL_THRESHOLDS, DEFAULT_SIGNAL_WEIGHTS } from '../../src/config/defaults';
import { runCausalBacktest } from '../../src/engines/backtestEngine';
import { analyzeDigitFrequencies } from '../../src/engines/frequencyEngine';
import { analyzeMarkovTransitions } from '../../src/engines/markovEngine';
import { analyzeSequentialPatterns } from '../../src/engines/patternEngine';
import { generateAnalyticalSignal } from '../../src/engines/signalEngine';
import { runStatisticalTests } from '../../src/engines/statisticalTests';
import type { TickRecord } from '../../src/types/market';
import type { BacktestConfig, Digit } from '../../src/types/quant';
import { chiSquarePValue, wilsonConfidenceInterval } from '../../src/utils/math';

describe('Quantitative & Statistical Engines', () => {
  it('handles empty buffers safely across all analytical engines', () => {
    const freq = analyzeDigitFrequencies([], 'R_100', 100);
    expect(freq.actualCount).toBe(0);
    expect(freq.latestDigit).toBeNull();
    expect(freq.digits).toHaveLength(10);
    expect(freq.digits[0].count).toBe(0);

    const markov = analyzeMarkovTransitions([], 100);
    expect(markov.transitionCount).toBe(0);
    expect(markov.isSufficient).toBe(false);

    const patterns = analyzeSequentialPatterns([], 100);
    expect(patterns.sampleSize).toBe(0);

    const stats = runStatisticalTests([], 100);
    expect(stats.sampleSize).toBe(0);
    expect(stats.sampleSufficiency.statusLabel).toBe('INSUFFICIENT');

    const sig = generateAnalyticalSignal({
      symbol: 'R_100',
      digits: [],
      windowSize: 100,
      mode: 'DIFFERS',
      targetDigit: 'AUTO_BEST',
      weights: DEFAULT_SIGNAL_WEIGHTS,
      thresholds: DEFAULT_SIGNAL_THRESHOLDS,
      dataQualityRatio: 1,
      isStale: false,
      source: 'LIVE',
    });
    expect(sig.hasSignal).toBe(false);
    expect(sig.evidenceClass).toBe('NO_SIGNAL');
  });

  it('computes exact digit frequencies, streaks, gaps, Wilson CI, and entropy', () => {
    // 100 ticks: 10 of each digit 0..9 in cycle
    const digits: Digit[] = Array.from({ length: 100 }, (_, i) => (i % 10) as Digit);
    const freq = analyzeDigitFrequencies(digits, 'R_100', 100);

    expect(freq.actualCount).toBe(100);
    expect(freq.latestDigit).toBe(9);
    expect(freq.chiSquareStat).toBeCloseTo(0, 6);
    expect(freq.chiSquarePValue).toBeCloseTo(1, 6);
    expect(freq.normalizedEntropy).toBeCloseTo(1, 6);
    expect(freq.digits[0].count).toBe(10);
    expect(freq.digits[0].frequency).toBeCloseTo(0.1, 6);
    expect(freq.digits[0].ticksSinceLast).toBe(9);
    expect(freq.digits[9].ticksSinceLast).toBe(0);
    expect(freq.digits[0].averageInterval).toBeCloseTo(10, 6);

    const [lo, hi] = wilsonConfidenceInterval(10, 100);
    expect(lo).toBeGreaterThan(0.05);
    expect(hi).toBeLessThan(0.18);
  });

  it('computes Markov transition counts and conditional probabilities accurately', () => {
    // Deterministic cycle 0->1->2->0->1->2...
    const digits: Digit[] = [0, 1, 2, 0, 1, 2, 0, 1, 2];
    const markov = analyzeMarkovTransitions(digits, 50);

    expect(markov.transitionCount).toBe(8);
    expect(markov.matrix[0][1].count).toBe(3);
    expect(markov.matrix[0][1].probability).toBeCloseTo(1.0, 6);
    expect(markov.matrix[1][2].count).toBe(3);
    expect(markov.matrix[2][0].count).toBe(2);
    expect(markov.matrix[0][0].count).toBe(0);
  });

  it('detects consecutive repeats and parity/high-low streaks', () => {
    const digits: Digit[] = [5, 5, 5, 2, 4, 2, 4];
    const pat = analyzeSequentialPatterns(digits, 50);
    expect(pat.consecutiveRepeatCount).toBe(2);
    expect(pat.longestRepeatStreak).toEqual({ digit: 5, length: 3 });
    expect(pat.alternatingRunCount).toBe(2); // 2-4-2 and 4-2-4
    expect(pat.currentOddEvenStreak).toEqual({ parity: 'EVEN', length: 4 });
  });

  it('validates chi-square p-value and Confidence Score sensitivity on skewed vs uniform distributions', () => {
    const skewed: Digit[] = [
      ...new Array<Digit>(40).fill(7),
      ...new Array<Digit>(60).fill(2),
    ];
    const stats = runStatisticalTests(skewed, 100, 0.05);
    expect(stats.chiSquare.significantAtAlpha).toBe(true);
    expect(stats.chiSquare.pValue).toBeLessThan(0.001);
    expect(stats.entropy.normalized).toBeLessThan(0.4);
    expect(stats.confidence.score).toBeGreaterThan(75);
    expect(stats.confidence.entropyWeight).toBeCloseTo(1.0, 4);
    expect(stats.confidence.isLowEdgeRegime).toBe(false);
    expect(stats.confidence.frequencyStdDev).toBeGreaterThan(0.1);
    expect(chiSquarePValue(0, 9)).toBe(1);

    const uniform: Digit[] = Array.from({ length: 100 }, (_, i) => (i % 10) as Digit);
    const uniformStats = runStatisticalTests(uniform, 100, 0.05);
    expect(uniformStats.confidence.score).toBe(0);
    expect(uniformStats.confidence.entropyWeight).toBeCloseTo(0.15, 4);
    expect(uniformStats.confidence.isLowEdgeRegime).toBe(true);
  });

  it('suppresses signals when feed is stale or data quality is low', () => {
    const biased: Digit[] = [
      ...new Array<Digit>(40).fill(3),
      ...new Array<Digit>(60).fill(8),
    ];
    const staleSig = generateAnalyticalSignal({
      symbol: 'R_100',
      digits: biased,
      windowSize: 100,
      mode: 'MATCHES',
      targetDigit: 8,
      weights: DEFAULT_SIGNAL_WEIGHTS,
      thresholds: DEFAULT_SIGNAL_THRESHOLDS,
      dataQualityRatio: 1,
      isStale: true,
      source: 'LIVE',
    });
    expect(staleSig.hasSignal).toBe(false);
    expect(staleSig.evidenceClass).toBe('NO_SIGNAL');
  });

  it('guarantees zero look-ahead bias in causal walk-forward backtester', () => {
    const baseTicks: TickRecord[] = Array.from({ length: 160 }, (_, i) => {
      const digit = (i % 5 === 0 ? 7 : i % 10) as Digit;
      return {
        id: `t-${i}`,
        symbol: 'R_100',
        epoch: 1700000000 + i * 2,
        receivedAt: 1700000000000 + i * 2000,
        rawQuote: `100.0${digit}`,
        numericQuote: Number(`100.0${digit}`),
        decimalPlaces: 2,
        lastDigit: digit,
        precisionStatus: 'EXACT',
        source: 'SIMULATION',
      };
    });

    const mutatedFutureTicks: TickRecord[] = baseTicks.map((t, idx) => {
      if (idx < 120) return t;
      return {
        ...t,
        rawQuote: '100.09',
        numericQuote: 100.09,
        lastDigit: 9,
      };
    });

    const config: BacktestConfig = {
      symbol: 'R_100',
      mode: 'DIFFERS',
      targetDigit: 'AUTO_BEST',
      windowSize: 50,
      minSampleSize: 50,
      minScoreThreshold: 55,
      trainRatio: 0.7,
      totalTicksToFetch: 160,
      stepSize: 1,
    };

    const reportA = runCausalBacktest(
      baseTicks,
      config,
      DEFAULT_SIGNAL_WEIGHTS,
      DEFAULT_SIGNAL_THRESHOLDS,
      'SIMULATION',
    );
    const reportB = runCausalBacktest(
      mutatedFutureTicks,
      config,
      DEFAULT_SIGNAL_WEIGHTS,
      DEFAULT_SIGNAL_THRESHOLDS,
      'SIMULATION',
    );

    // Observations strictly before index 120 must have identical signal predictions & scores
    const pre120A = reportA.observations.filter((o) => o.index < 120);
    const pre120B = reportB.observations.filter((o) => o.index < 120);
    expect(pre120A.length).toBe(pre120B.length);
    for (let k = 0; k < pre120A.length; k++) {
      expect(pre120A[k].targetDigit).toBe(pre120B[k].targetDigit);
      expect(pre120A[k].analyticalScore).toBe(pre120B[k].analyticalScore);
      expect(pre120A[k].estimatedProbability).toBe(pre120B[k].estimatedProbability);
    }
  });
});
