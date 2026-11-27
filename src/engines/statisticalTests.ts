import { DIGITS, type Digit, type StatisticalTestsResult } from '../types/quant';
import { chiSquarePValue, clamp, mean, stdDev } from '../utils/math';

const MAX_ENTROPY_BITS = Math.log2(10);

function computeAutocorrelation(values: number[], lag: number): number {
  const n = values.length;
  if (n <= lag + 2) return 0;
  const avg = mean(values);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const d = values[i] - avg;
    den += d * d;
    if (i >= lag) {
      num += d * (values[i - lag] - avg);
    }
  }
  if (den === 0) return 0;
  return num / den;
}

export function runStatisticalTests(
  digitsSequence: Digit[],
  windowSize: number,
  alpha: number = 0.05,
): StatisticalTestsResult {
  const slice =
    digitsSequence.length > windowSize
      ? digitsSequence.slice(-windowSize)
      : digitsSequence;

  const n = slice.length;
  const counts = new Array<number>(10).fill(0);
  for (const d of slice) counts[d]++;

  const expected = n * 0.1;
  let chiSq = 0;
  let shannonBits = 0;

  if (n > 0) {
    for (const d of DIGITS) {
      const diff = counts[d] - expected;
      chiSq += (diff * diff) / expected;
      const p = counts[d] / n;
      if (p > 0) shannonBits -= p * Math.log2(p);
    }
  }

  const pValue = n > 0 ? chiSquarePValue(chiSq, 9) : 1;
  const bonferroniAlpha = alpha / 10;
  const sufficientForChiSquare = n >= 50; // expected cell frequency >= 5
  const sufficientForMarkov = n >= 200;
  const sufficientForBasicFreq = n >= 25;

  const lag1 = computeAutocorrelation(slice, 1);
  const lag2 = computeAutocorrelation(slice, 2);
  const lag1ZScore = n > 2 ? lag1 * Math.sqrt(n) : 0;
  const significantSerialDependence = n >= 30 && Math.abs(lag1ZScore) >= 1.96;

  const normalized = n > 0 ? clamp(shannonBits / MAX_ENTROPY_BITS, 0, 1) : 0;
  const redundancy = 1 - normalized;

  // Confidence Score based on standard deviation of recent digit frequencies,
  // weighted higher when normalized entropy is low to filter out near-uniform low-edge regimes.
  const recentSlice = n > 100 ? slice.slice(-100) : slice;
  const recentN = recentSlice.length;
  const recentCounts = new Array<number>(10).fill(0);
  for (const d of recentSlice) recentCounts[d]++;
  const recentFrequencies =
    recentN > 0
      ? DIGITS.map((d) => recentCounts[d] / recentN)
      : new Array<number>(10).fill(0.1);

  const frequencyStdDev = recentN > 0 ? stdDev(recentFrequencies) : 0;
  const expectedUniformStdDev = recentN > 0 ? Math.sqrt(0.09 / recentN) : 0;
  const stdDevExcessRatio =
    recentN >= 10
      ? frequencyStdDev / Math.max(0.005, expectedUniformStdDev)
      : 0;

  // Low-entropy weighting: 1.0 when H_norm <= 0.96, tapering down to 0.15 as H_norm -> 1.0
  const lowEntropyBoost = n > 0 ? clamp((1 - normalized) / 0.04, 0, 1) : 0;
  const entropyWeight =
    n > 0 ? Number(clamp(0.15 + 0.85 * lowEntropyBoost, 0.15, 1.0).toFixed(4)) : 0.15;

  const dispersionSignal = clamp((stdDevExcessRatio - 0.65) / 1.6, 0, 1);
  const absoluteSpreadSignal = clamp((frequencyStdDev - 0.01) / 0.055, 0, 1);
  const sampleReliability = clamp(n / 100, 0, 1);

  const rawConfidence =
    (0.55 * dispersionSignal + 0.45 * absoluteSpreadSignal) *
    entropyWeight *
    (0.35 + 0.65 * sampleReliability);
  const confidenceScore =
    n >= 10 ? Number(clamp(rawConfidence * 100, 0, 100).toFixed(1)) : 0;
  const isLowEdgeRegime = n < 25 || confidenceScore < 35 || normalized > 0.985;

  const confidenceInterpretation =
    n < 25
      ? `Collecting minimum sample (${n}/25 ticks) before Confidence Score stabilizes.`
      : isLowEdgeRegime
        ? `High entropy (${(normalized * 100).toFixed(1)}%) and modest digit frequency StdDev (${(frequencyStdDev * 100).toFixed(2)}%) indicate a near-uniform low-edge regime; prediction weights are dampened (${(entropyWeight * 100).toFixed(0)}%).`
        : `Low entropy (${(normalized * 100).toFixed(1)}%) paired with elevated recent frequency StdDev (${(frequencyStdDev * 100).toFixed(2)}%, ${stdDevExcessRatio.toFixed(2)}x uniform σ) lifts Confidence Score to ${confidenceScore.toFixed(1)}/100.`;

  const limitations: string[] = [];
  if (n < 25) {
    limitations.push(`Sample size (${n}) is below minimum 25 ticks for descriptive frequency.`);
  }
  if (!sufficientForChiSquare) {
    limitations.push(
      `Expected count per digit (${expected.toFixed(1)}) is below 5; Chi-square p-value requires N >= 50.`,
    );
  }
  if (!sufficientForMarkov) {
    limitations.push(
      `Sample size (${n}) yields sparse 10x10 Markov cells; transition estimates stabilize at N >= 200.`,
    );
  }
  limitations.push(
    `Testing 10 digits simultaneously inflates false positives; Bonferroni-adjusted per-digit alpha is ${bonferroniAlpha.toFixed(4)}.`,
  );
  limitations.push(
    'A low p-value or high Confidence Score indicates historical non-uniformity in this window, not guaranteed future predictability.',
  );

  let statusLabel: 'INSUFFICIENT' | 'MODERATE' | 'ADEQUATE' | 'HIGH' = 'INSUFFICIENT';
  if (n >= 500) statusLabel = 'HIGH';
  else if (n >= 200) statusLabel = 'ADEQUATE';
  else if (n >= 50) statusLabel = 'MODERATE';

  const significantAtAlpha = sufficientForChiSquare && pValue < alpha;

  const chiInterpretation =
    n < 50
      ? 'Chi-square test deferred: expected frequency per digit < 5 (requires at least 50 ticks).'
      : significantAtAlpha
        ? `Distribution departs from uniform baseline at alpha=${alpha} (chi2=${chiSq.toFixed(2)}, p=${pValue.toFixed(4)}). Could reflect sampling variance or short-term clustering.`
        : `Consistent with uniform 10% distribution (chi2=${chiSq.toFixed(2)}, p=${pValue.toFixed(4)} >= ${alpha}).`;

  const serialInterpretation =
    n < 30
      ? 'Autocorrelation requires at least 30 ticks for asymptotic Bartlett bounds.'
      : significantSerialDependence
        ? `Lag-1 autocorrelation (r=${lag1.toFixed(3)}, z=${lag1ZScore.toFixed(2)}) exceeds +/-1.96 white-noise bound.`
        : `No statistically significant lag-1 linear dependence detected (r=${lag1.toFixed(3)}, z=${lag1ZScore.toFixed(2)}).`;

  return {
    sampleSize: n,
    chiSquare: {
      statistic: chiSq,
      degreesOfFreedom: 9,
      pValue,
      significantAtAlpha,
      alpha,
      bonferroniAlpha,
      interpretation: chiInterpretation,
    },
    entropy: {
      shannonBits,
      maxBits: MAX_ENTROPY_BITS,
      normalized,
      redundancy,
    },
    autocorrelation: {
      lag1,
      lag2,
      lag1ZScore,
      significantSerialDependence,
      interpretation: serialInterpretation,
    },
    sampleSufficiency: {
      sufficientForBasicFreq,
      sufficientForChiSquare,
      sufficientForMarkov,
      statusLabel,
      limitations,
    },
    confidence: {
      score: confidenceScore,
      frequencyStdDev,
      expectedUniformStdDev,
      stdDevExcessRatio,
      entropyWeight,
      isLowEdgeRegime,
      interpretation: confidenceInterpretation,
    },
  };
}
