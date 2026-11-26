import {
  DIGITS,
  type Digit,
  type DigitStats,
  type DigitTemperature,
  type FrequencyAnalysisResult,
} from '../types/quant';
import { chiSquarePValue, clamp, wilsonConfidenceInterval } from '../utils/math';

const EXPECTED_UNIFORM = 0.1;
const MAX_ENTROPY_BITS = Math.log2(10);

export function analyzeDigitFrequencies(
  digitsSequence: Digit[],
  symbol: string,
  requestedWindowSize: number,
): FrequencyAnalysisResult {
  const windowSlice =
    digitsSequence.length > requestedWindowSize
      ? digitsSequence.slice(-requestedWindowSize)
      : digitsSequence;

  const n = windowSlice.length;
  const counts = new Array<number>(10).fill(0);
  const positions: number[][] = Array.from({ length: 10 }, () => []);
  const currentStreakArr = new Array<number>(10).fill(0);
  const longestStreakArr = new Array<number>(10).fill(0);

  let runDigit: Digit | null = null;
  let runLen = 0;

  for (let i = 0; i < n; i++) {
    const d = windowSlice[i];
    counts[d]++;
    positions[d].push(i);

    if (d === runDigit) {
      runLen++;
    } else {
      runDigit = d;
      runLen = 1;
    }
    if (runLen > longestStreakArr[d]) {
      longestStreakArr[d] = runLen;
    }
  }

  if (n > 0 && runDigit !== null) {
    currentStreakArr[runDigit] = runLen;
  }

  // Short rolling window (last min(25, n))
  const shortWindowLen = Math.min(25, n);
  const shortCounts = new Array<number>(10).fill(0);
  if (shortWindowLen > 0) {
    for (let i = n - shortWindowLen; i < n; i++) {
      shortCounts[windowSlice[i]]++;
    }
  }

  // Multi-window consistency across available sub-windows [25, 50, 100, 200, 500, 1000]
  const checkWindows = [25, 50, 100, 200, 500, 1000].filter((w) => n >= w);
  const subWindowFreqs: number[][] = checkWindows.map((w) => {
    const sub = windowSlice.slice(-w);
    const sc = new Array<number>(10).fill(0);
    for (const d of sub) sc[d]++;
    return sc.map((c) => c / w);
  });

  // Chi-square & Shannon entropy
  let chiSquareStat = 0;
  let entropyBits = 0;
  const expectedCount = n * EXPECTED_UNIFORM;

  if (n > 0) {
    for (const d of DIGITS) {
      const diff = counts[d] - expectedCount;
      chiSquareStat += (diff * diff) / expectedCount;
      const p = counts[d] / n;
      if (p > 0) {
        entropyBits -= p * Math.log2(p);
      }
    }
  }

  const chiSqP = n > 0 ? chiSquarePValue(chiSquareStat, 9) : 1;
  const normalizedEntropy = n > 0 ? clamp(entropyBits / MAX_ENTROPY_BITS, 0, 1) : 0;

  // Standard error under uniform null p=0.10: sqrt(0.1 * 0.9 / n) = 0.3 / sqrt(n)
  const se = n > 0 ? Math.sqrt((EXPECTED_UNIFORM * (1 - EXPECTED_UNIFORM)) / n) : 0;

  const digitStats: DigitStats[] = DIGITS.map((d) => {
    const count = counts[d];
    const frequency = n > 0 ? count / n : 0;
    const percentage = frequency * 100;
    const deviation = n > 0 ? frequency - EXPECTED_UNIFORM : 0;
    const relativeDeviation = n > 0 ? deviation / EXPECTED_UNIFORM : 0;
    const zScore = n > 0 && se > 0 ? deviation / se : 0;

    const occPositions = positions[d];
    const lastOccurrenceIndex =
      occPositions.length > 0 ? occPositions[occPositions.length - 1] : null;
    const ticksSinceLast =
      n === 0
        ? 0
        : lastOccurrenceIndex === null
          ? n
          : n - 1 - lastOccurrenceIndex;

    let averageInterval: number | null = null;
    if (occPositions.length >= 2) {
      let gapSum = 0;
      for (let k = 1; k < occPositions.length; k++) {
        gapSum += occPositions[k] - occPositions[k - 1];
      }
      averageInterval = gapSum / (occPositions.length - 1);
    }

    const rollingFrequencyShort =
      shortWindowLen > 0 ? shortCounts[d] / shortWindowLen : 0;

    // Consistency across checked windows: how consistently does deviation keep same direction & bounded spread
    let multiWindowConsistency = 0.5;
    if (subWindowFreqs.length >= 2) {
      const targetSign = Math.sign(deviation);
      let aligned = 0;
      let spreadSum = 0;
      for (const wf of subWindowFreqs) {
        const wDev = wf[d] - EXPECTED_UNIFORM;
        if (targetSign === 0 || Math.sign(wDev) === targetSign) {
          aligned++;
        }
        spreadSum += Math.abs(wf[d] - frequency);
      }
      const signAgreement = aligned / subWindowFreqs.length;
      const avgSpread = spreadSum / subWindowFreqs.length;
      const stability = clamp(1 - avgSpread / 0.08, 0, 1);
      multiWindowConsistency = clamp(0.6 * signAgreement + 0.4 * stability, 0, 1);
    } else if (n > 0) {
      multiWindowConsistency = clamp(1 - Math.abs(rollingFrequencyShort - frequency) / 0.1, 0, 1);
    }

    const { classification, evidence, limitation } = classifyDigitTemperature(
      d,
      n,
      count,
      frequency,
      zScore,
      ticksSinceLast,
      averageInterval,
    );

    return {
      digit: d,
      count,
      frequency,
      percentage,
      expectedFrequency: EXPECTED_UNIFORM,
      deviation,
      relativeDeviation,
      zScore,
      lastOccurrenceIndex,
      ticksSinceLast,
      averageInterval,
      currentStreak: currentStreakArr[d],
      longestStreak: longestStreakArr[d],
      rollingFrequencyShort,
      multiWindowConsistency,
      classification,
      classificationEvidence: evidence,
      classificationLimitation: limitation,
      wilsonCI: wilsonConfidenceInterval(count, n),
    };
  });

  const sortedDesc = [...digitStats].sort((a, b) => b.count - a.count || a.digit - b.digit);
  const sortedAsc = [...digitStats].sort((a, b) => a.count - b.count || a.digit - b.digit);
  const sortedOverdue = [...digitStats].sort(
    (a, b) => b.ticksSinceLast - a.ticksSinceLast || a.digit - b.digit,
  );

  return {
    symbol,
    windowSize: requestedWindowSize,
    actualCount: n,
    digits: digitStats,
    mostFrequent: sortedDesc.slice(0, 3),
    leastFrequent: sortedAsc.slice(0, 3),
    longestOverdue: sortedOverdue.slice(0, 3),
    chiSquareStat,
    chiSquarePValue: chiSqP,
    entropyBits,
    normalizedEntropy,
    latestDigit: n > 0 ? windowSlice[n - 1] : null,
    computedAt: Date.now(),
  };
}

function classifyDigitTemperature(
  digit: Digit,
  sampleSize: number,
  count: number,
  frequency: number,
  zScore: number,
  ticksSinceLast: number,
  averageInterval: number | null,
): {
  classification: DigitTemperature;
  evidence: string;
  limitation: string;
} {
  if (sampleSize < 25) {
    return {
      classification: 'NEUTRAL',
      evidence: `Observed ${count}/${sampleSize} ticks; insufficient sample (<25) for classification.`,
      limitation: 'Small sample variance dominates; wait for at least 25-50 ticks.',
    };
  }

  // Overdue threshold: missing for >= 25 ticks (P(0 in 25) = 0.9^25 = 7.18%) and >= 2x expected interval of 10
  const isOverdue = ticksSinceLast >= Math.max(22, Math.round((averageInterval ?? 10) * 2.2));
  const isHot = zScore >= 1.45 && frequency > EXPECTED_UNIFORM;
  const isCold = zScore <= -1.45 && frequency < EXPECTED_UNIFORM;

  if (isHot) {
    return {
      classification: 'HOT',
      evidence: `Digit ${digit} occurred ${count}/${sampleSize} (${(frequency * 100).toFixed(1)}%, z=${zScore.toFixed(2)}) above 10.0% baseline.`,
      limitation: 'Historical clustering in a finite window does not imply future persistence.',
    };
  }

  if (isOverdue && (isCold || ticksSinceLast >= 25)) {
    return {
      classification: 'OVERDUE',
      evidence: `Digit ${digit} absent for ${ticksSinceLast} ticks (expected mean gap: 10.0 ticks; observed: ${(frequency * 100).toFixed(1)}%).`,
      limitation: 'Gambler’s fallacy warning: overdue digits do NOT have elevated probability on independent draws.',
    };
  }

  if (isCold) {
    return {
      classification: 'COLD',
      evidence: `Digit ${digit} occurred ${count}/${sampleSize} (${(frequency * 100).toFixed(1)}%, z=${zScore.toFixed(2)}) below 10.0% baseline.`,
      limitation: 'Low empirical frequency in this window may reflect normal random sampling fluctuation.',
    };
  }

  if (isOverdue) {
    return {
      classification: 'OVERDUE',
      evidence: `Digit ${digit} has not appeared for ${ticksSinceLast} consecutive ticks.`,
      limitation: 'Absence run length alone is descriptive only and not predictive of an imminent match.',
    };
  }

  return {
    classification: 'NEUTRAL',
    evidence: `Digit ${digit} at ${(frequency * 100).toFixed(1)}% (z=${zScore.toFixed(2)}), within expected sampling variance around 10%.`,
    limitation: 'No statistically notable frequency or gap anomaly in the selected window.',
  };
}
