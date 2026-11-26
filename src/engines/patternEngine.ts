import type {
  Digit,
  PatternAnalysisResult,
  SequenceCluster,
} from '../types/quant';
import { clamp } from '../utils/math';

export function analyzeSequentialPatterns(
  digitsSequence: Digit[],
  windowSize: number,
): PatternAnalysisResult {
  const slice =
    digitsSequence.length > windowSize
      ? digitsSequence.slice(-windowSize)
      : digitsSequence;

  const n = slice.length;
  if (n === 0) {
    return {
      sampleSize: 0,
      consecutiveRepeatCount: 0,
      consecutiveRepeatRate: 0,
      alternatingRunCount: 0,
      currentRepeatStreak: { digit: null, length: 0 },
      longestRepeatStreak: { digit: null, length: 0 },
      oddCount: 0,
      evenCount: 0,
      oddRatio: 0,
      currentOddEvenStreak: { parity: null, length: 0 },
      highCount: 0,
      lowCount: 0,
      highRatio: 0,
      currentHighLowStreak: { band: null, length: 0 },
      repeatedShortSequences: [],
      patternRegularityScore: 0,
    };
  }

  let consecutiveRepeatCount = 0;
  let alternatingRunCount = 0;

  let curRepeatDigit: Digit = slice[0];
  let curRepeatLen = 1;
  let longestRepeatDigit: Digit = slice[0];
  let longestRepeatLen = 1;

  let oddCount = 0;
  let evenCount = 0;
  let highCount = 0;
  let lowCount = 0;

  let curParity: 'ODD' | 'EVEN' = slice[0] % 2 === 1 ? 'ODD' : 'EVEN';
  let curParityLen = 0;

  let curBand: 'HIGH' | 'LOW' = slice[0] >= 5 ? 'HIGH' : 'LOW';
  let curBandLen = 0;

  const seqCounts = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const d = slice[i];
    const isOdd = d % 2 === 1;
    const isHigh = d >= 5;

    if (isOdd) oddCount++;
    else evenCount++;

    if (isHigh) highCount++;
    else lowCount++;

    const parity: 'ODD' | 'EVEN' = isOdd ? 'ODD' : 'EVEN';
    if (parity === curParity) curParityLen++;
    else {
      curParity = parity;
      curParityLen = 1;
    }

    const band: 'HIGH' | 'LOW' = isHigh ? 'HIGH' : 'LOW';
    if (band === curBand) curBandLen++;
    else {
      curBand = band;
      curBandLen = 1;
    }

    if (i > 0) {
      if (d === slice[i - 1]) {
        consecutiveRepeatCount++;
        curRepeatLen++;
      } else {
        curRepeatDigit = d;
        curRepeatLen = 1;
      }
      if (curRepeatLen > longestRepeatLen) {
        longestRepeatLen = curRepeatLen;
        longestRepeatDigit = d;
      }

      // 2-digit cluster
      const seq2 = `${slice[i - 1]}${d}`;
      seqCounts.set(seq2, (seqCounts.get(seq2) ?? 0) + 1);
    }

    if (i >= 2) {
      const seq3 = `${slice[i - 2]}${slice[i - 1]}${d}`;
      seqCounts.set(seq3, (seqCounts.get(seq3) ?? 0) + 1);

      // Alternating A-B-A pattern where A != B
      if (slice[i] === slice[i - 2] && slice[i] !== slice[i - 1]) {
        alternatingRunCount++;
      }
    }
  }

  const consecutiveRepeatRate = n > 1 ? consecutiveRepeatCount / (n - 1) : 0;

  const repeatedShortSequences: SequenceCluster[] = [];
  for (const [sequence, count] of seqCounts.entries()) {
    if (count < 2) continue;
    const len = sequence.length;
    const trials = Math.max(1, n - len + 1);
    const expectedRandomCount = trials / Math.pow(10, len);
    repeatedShortSequences.push({
      sequence,
      count,
      expectedRandomCount,
      ratio: count / Math.max(0.01, expectedRandomCount),
    });
  }

  repeatedShortSequences.sort((a, b) => b.ratio - a.ratio || b.count - a.count);

  const oddRatio = oddCount / n;
  const highRatio = highCount / n;

  // Descriptive regularity score: measures how much parity/band/repeats depart from 50/50 & 10%
  const parityImbalance = Math.abs(oddRatio - 0.5) * 2;
  const bandImbalance = Math.abs(highRatio - 0.5) * 2;
  const repeatDeviation = Math.abs(consecutiveRepeatRate - 0.1) / 0.1;
  const patternRegularityScore = clamp(
    0.4 * parityImbalance + 0.4 * bandImbalance + 0.2 * clamp(repeatDeviation, 0, 1),
    0,
    1,
  );

  return {
    sampleSize: n,
    consecutiveRepeatCount,
    consecutiveRepeatRate,
    alternatingRunCount,
    currentRepeatStreak: { digit: curRepeatDigit, length: curRepeatLen },
    longestRepeatStreak: { digit: longestRepeatDigit, length: longestRepeatLen },
    oddCount,
    evenCount,
    oddRatio,
    currentOddEvenStreak: { parity: curParity, length: curParityLen },
    highCount,
    lowCount,
    highRatio,
    currentHighLowStreak: { band: curBand, length: curBandLen },
    repeatedShortSequences: repeatedShortSequences.slice(0, 12),
    patternRegularityScore,
  };
}
