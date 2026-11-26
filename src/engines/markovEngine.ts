import {
  DIGITS,
  type Digit,
  type MarkovAnalysisResult,
  type MarkovTransitionCell,
} from '../types/quant';
import { clamp } from '../utils/math';

const EXPECTED_CONDITIONAL = 0.1;

function buildMatrix(digits: Digit[]): {
  counts: number[][];
  rowTotals: number[];
  transitionCount: number;
  matrix: MarkovTransitionCell[][];
} {
  const counts: number[][] = Array.from({ length: 10 }, () => new Array<number>(10).fill(0));
  const rowTotals = new Array<number>(10).fill(0);
  const transitionCount = Math.max(0, digits.length - 1);

  for (let i = 0; i < digits.length - 1; i++) {
    const from = digits[i];
    const to = digits[i + 1];
    counts[from][to]++;
    rowTotals[from]++;
  }

  const matrix: MarkovTransitionCell[][] = DIGITS.map((from) => {
    const rowSum = rowTotals[from];
    return DIGITS.map((to) => {
      const count = counts[from][to];
      const probability = rowSum > 0 ? count / rowSum : 0;
      const lift = rowSum > 0 ? probability / EXPECTED_CONDITIONAL : 0;
      return {
        from,
        to,
        count,
        probability,
        expectedProbability: EXPECTED_CONDITIONAL,
        lift,
        rowSampleSize: rowSum,
      };
    });
  });

  return { counts, rowTotals, transitionCount, matrix };
}

export function analyzeMarkovTransitions(
  digitsSequence: Digit[],
  windowSize: number,
): MarkovAnalysisResult {
  const slice =
    digitsSequence.length > windowSize
      ? digitsSequence.slice(-windowSize)
      : digitsSequence;

  const { counts, rowTotals, transitionCount, matrix } = buildMatrix(slice);

  const flatCells = matrix.flat();
  const populatedCells = flatCells.filter((c) => c.rowSampleSize >= 3);

  const topTransitions = [...populatedCells]
    .sort((a, b) => b.probability - a.probability || b.count - a.count)
    .slice(0, 8);

  const rareTransitions = [...populatedCells]
    .sort((a, b) => a.probability - b.probability || a.count - b.count)
    .slice(0, 8);

  // Chi-square of independence across 10x10 table to derive Cramér's V
  let cramersV = 0;
  if (transitionCount >= 50) {
    const colTotals = new Array<number>(10).fill(0);
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        colTotals[c] += counts[r][c];
      }
    }
    let chiSq = 0;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const expected = (rowTotals[r] * colTotals[c]) / transitionCount;
        if (expected > 0) {
          const diff = counts[r][c] - expected;
          chiSq += (diff * diff) / expected;
        }
      }
    }
    // df_min = min(10 - 1, 10 - 1) = 9
    cramersV = clamp(Math.sqrt(chiSq / (transitionCount * 9)), 0, 1);
  }

  // Multi-window transition consistency: compare half-window vs full-window probabilities
  let multiWindowConsistency = 0.5;
  if (slice.length >= 80) {
    const half = slice.slice(-Math.floor(slice.length / 2));
    const halfBuild = buildMatrix(half);
    let absDiffSum = 0;
    let pairs = 0;
    for (let r = 0; r < 10; r++) {
      if (rowTotals[r] >= 5 && halfBuild.rowTotals[r] >= 3) {
        for (let c = 0; c < 10; c++) {
          absDiffSum += Math.abs(
            matrix[r][c].probability - halfBuild.matrix[r][c].probability,
          );
          pairs++;
        }
      }
    }
    if (pairs > 0) {
      const meanAbsDiff = absDiffSum / pairs;
      multiWindowConsistency = clamp(1 - meanAbsDiff / 0.12, 0, 1);
    }
  }

  // A 10x10 Markov matrix has 100 cells; for >= 2 average per cell we want >= 200 transitions
  const isSufficient = transitionCount >= 200;

  return {
    sampleSize: slice.length,
    transitionCount,
    matrix,
    topTransitions,
    rareTransitions,
    rowSampleSufficiency: rowTotals,
    isSufficient,
    multiWindowConsistency,
    cramersV,
  };
}
