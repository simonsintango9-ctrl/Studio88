import { describe, expect, it } from 'vitest';
import {
  computePredictionPerformance,
  settlePendingPredictions,
} from '../../src/engines/performanceTracker';
import { runMatchesPredictionEngine } from '../../src/engines/predictionEngine';
import type { TickRecord } from '../../src/types/market';
import type { Digit, RecordedPrediction } from '../../src/types/quant';

function seededSequence(length: number, biasedDigit?: Digit, biasProb = 0): Digit[] {
  let state = 987654321;
  const out: Digit[] = [];
  for (let i = 0; i < length; i++) {
    state = (1664525 * state + 1013904223) >>> 0;
    const u = state / 4294967296;
    if (biasedDigit !== undefined && u < biasProb) {
      out.push(biasedDigit);
    } else {
      state = (1664525 * state + 1013904223) >>> 0;
      const u2 = state / 4294967296;
      out.push(Math.floor(u2 * 10) as Digit);
    }
  }
  return out;
}

describe('Multi-Algorithm Prediction Engine & Performance Tracker', () => {
  it('analyzes 25/50/100/200/500 windows and normalizes probabilities to 1.0', () => {
    const uniform500 = seededSequence(500);

    const out = runMatchesPredictionEngine({
      symbol: 'R_100',
      digits: uniform500,
      latestEpoch: 1700000500,
      payoutMultiplier: 8.9,
      minSampleSize: 50,
      dataQualityRatio: 1,
      isStale: false,
    });

    expect(out.windowsAnalyzed).toEqual([25, 50, 100, 200, 500]);
    expect(out.candidates).toHaveLength(10);

    const totalProb = out.candidates.reduce(
      (acc, c) => acc + c.ensembleProbability,
      0,
    );
    expect(totalProb).toBeCloseTo(1.0, 6);

    // On uniform ~10% distribution at 8.9x payout, lower-bound EV is negative -> must emit NO_TRADE
    expect(out.recommendation).toBe('NO_TRADE');
    expect(out.recommendedDigit).toBeNull();
    expect(out.topCandidate?.expectedValueLowerBound).toBeLessThan(0);
    expect(out.gateReasons.length).toBeGreaterThan(0);
    expect(out.confidenceScore).toBeLessThan(35);
    expect(out.entropyWeight).toBeLessThan(0.6);
  });

  it('emits SIGNAL when strong multi-algorithm positive lower-bound EV exists', () => {
    const skewed = seededSequence(500, 7, 0.38);

    const out = runMatchesPredictionEngine({
      symbol: '1HZ100V',
      digits: skewed,
      latestEpoch: 1700001000,
      payoutMultiplier: 8.9,
      minSampleSize: 50,
      dataQualityRatio: 1,
      isStale: false,
      requirePositiveLowerBoundEv: true,
    });

    expect(out.topCandidate?.digit).toBe(7);
    expect(out.topCandidate?.rank).toBe(1);
    expect(out.topCandidate?.expectedValueLowerBound).toBeGreaterThan(0);
    expect(out.recommendation).toBe('SIGNAL');
    expect(out.recommendedDigit).toBe(7);
    expect(out.confidenceScore).toBeGreaterThan(75);
    expect(out.entropyWeight).toBeCloseTo(1.0, 4);
    expect(out.recentFrequencyStdDev).toBeGreaterThan(0.05);
  });

  it('emits NO_TRADE when feed is stale or sample is below minimum', () => {
    const short: Digit[] = [7, 7, 7, 7, 7, 7, 7, 7, 7, 7];
    const out = runMatchesPredictionEngine({
      symbol: 'R_50',
      digits: short,
      latestEpoch: 1700000010,
      payoutMultiplier: 8.9,
      minSampleSize: 50,
      dataQualityRatio: 1,
      isStale: true,
    });

    expect(out.recommendation).toBe('NO_TRADE');
    expect(out.gateReasons.some((r) => /stale/i.test(r))).toBe(true);
    expect(out.gateReasons.some((r) => /Insufficient/i.test(r))).toBe(true);
  });

  it('settles pending predictions on next arriving tick and measures performance metrics', () => {
    const pending: RecordedPrediction[] = [
      {
        id: 'p1',
        symbol: 'R_100',
        source: 'LIVE',
        baseTickId: 't1',
        baseEpoch: 1000,
        recordedAt: 1000000,
        sampleSize: 200,
        recommendation: 'SIGNAL',
        targetDigit: 4,
        estimatedProbability: 0.25,
        confidenceInterval: [0.19, 0.31],
        expectedValue: 1.225,
        payoutMultiplier: 8.9,
        status: 'PENDING',
      },
      {
        id: 'p2',
        symbol: 'R_100',
        source: 'LIVE',
        baseTickId: 't1',
        baseEpoch: 1000,
        recordedAt: 1000001,
        sampleSize: 200,
        recommendation: 'NO_TRADE',
        targetDigit: 2,
        estimatedProbability: 0.1,
        confidenceInterval: [0.06, 0.15],
        expectedValue: -0.11,
        payoutMultiplier: 8.9,
        status: 'PENDING',
      },
    ];

    const nextTick: TickRecord = {
      id: 't2',
      symbol: 'R_100',
      epoch: 1002,
      receivedAt: 1002000,
      rawQuote: '428.54',
      numericQuote: 428.54,
      decimalPlaces: 2,
      lastDigit: 4,
      precisionStatus: 'EXACT',
      source: 'LIVE',
    };

    const { updated, newlySettledCount } = settlePendingPredictions(pending, nextTick);
    expect(newlySettledCount).toBe(2);
    expect(updated[0].status).toBe('SETTLED');
    expect(updated[0].hit).toBe(true);
    expect(updated[0].pnlUnits).toBeCloseTo(7.9, 6);
    expect(updated[1].hit).toBe(false);
    expect(updated[1].pnlUnits).toBe(0);

    const perf = computePredictionPerformance(updated);
    expect(perf.settledCount).toBe(2);
    expect(perf.signalHits).toBe(1);
    expect(perf.signalHitRate).toBe(1);
    expect(perf.noTradeCounterfactualHitRate).toBe(0);
    expect(perf.cumulativeSignalPnl).toBeCloseTo(7.9, 4);
    expect(perf.peakSignalPnl).toBeCloseTo(7.9, 4);
    expect(perf.currentDrawdownUnits).toBe(0);
    expect(perf.maxDrawdownUnits).toBe(0);
    expect(perf.brierScore).not.toBeNull();
    expect(perf.logLoss).not.toBeNull();
  });

  it('evaluates short-term momentum, signal filters, and ENSEMBLE_EV out-of-sample backtesting', async () => {
    const { runCausalBacktest } = await import('../../src/engines/backtestEngine');
    const { DEFAULT_SIGNAL_THRESHOLDS, DEFAULT_SIGNAL_WEIGHTS } = await import(
      '../../src/config/defaults'
    );

    const biasedDigits = seededSequence(240, 5, 0.35);
    const ticks: TickRecord[] = biasedDigits.map((d, idx) => ({
      id: `sim-${idx}`,
      symbol: 'R_100',
      epoch: 1700000000 + idx * 2,
      receivedAt: 1700000000000 + idx * 2000,
      rawQuote: `400.0${d}`,
      numericQuote: Number(`400.0${d}`),
      decimalPlaces: 2,
      lastDigit: d,
      precisionStatus: 'EXACT',
      source: 'SIMULATION',
    }));

    const out = runMatchesPredictionEngine({
      symbol: 'R_100',
      digits: biasedDigits,
      latestEpoch: 1700000500,
      payoutMultiplier: 8.9,
      minSampleSize: 50,
      dataQualityRatio: 1,
      isStale: false,
      bayesianPriorWeight: 80,
      maxNormalizedEntropy: 0.99,
      requireChiSquareSignificant: true,
    });

    expect(out.filterChecks.length).toBe(8);
    expect(typeof out.topCandidate?.shortTermMomentum).toBe('number');
    expect(out.topSignalStability).toBeGreaterThanOrEqual(0);
    expect(out.topSignalStability).toBeLessThanOrEqual(1);

    const report = runCausalBacktest(
      ticks,
      {
        symbol: 'R_100',
        strategy: 'ENSEMBLE_EV',
        mode: 'MATCHES',
        targetDigit: 'AUTO_BEST',
        windowSize: 100,
        minSampleSize: 50,
        minScoreThreshold: 60,
        payoutMultiplier: 8.9,
        trainRatio: 0.7,
        totalTicksToFetch: 240,
        stepSize: 1,
      },
      DEFAULT_SIGNAL_WEIGHTS,
      DEFAULT_SIGNAL_THRESHOLDS,
      'SIMULATION',
    );

    expect(report.totalObservationsEvaluated).toBe(140);
    expect(report.totalAnalyticalSignals).toBeGreaterThan(0);
    expect(report.outOfSampleSignals).toBeGreaterThan(0);
    expect(typeof report.outOfSamplePnlUnits).toBe('number');
    expect(report.maxDrawdownUnits).toBeGreaterThanOrEqual(0);
    expect(report.outOfSampleMaxDrawdownUnits).toBeGreaterThanOrEqual(0);
  });
});
