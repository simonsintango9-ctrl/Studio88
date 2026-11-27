import {
  DIGITS,
  type Digit,
  type DigitPredictionCandidate,
  type FilterCheckResult,
  type MultiWindowDigitProfile,
  type PredictionEngineOutput,
} from '../types/quant';
import { clamp, stdDev, wilsonConfidenceInterval } from '../utils/math';
import { analyzeDigitFrequencies } from './frequencyEngine';
import { analyzeMarkovTransitions } from './markovEngine';
import { runStatisticalTests } from './statisticalTests';

export const PREDICTION_WINDOWS = [25, 50, 100, 200, 500] as const;

export interface PredictionEngineParams {
  symbol: string;
  digits: Digit[];
  latestEpoch: number | null;
  payoutMultiplier: number; // Total return per 1.0 stake on Matches win (e.g., 8.9)
  minSampleSize: number;
  dataQualityRatio: number;
  isStale: boolean;
  bayesianPriorWeight?: number; // Dirichlet prior concentration (default 120)
  minModelAgreement?: number; // default 0.45
  maxNormalizedEntropy?: number; // default 0.998 (filter near-pure noise when < 1.0)
  requireChiSquareSignificant?: boolean;
  requirePositiveLowerBoundEv?: boolean;
  minExpectedValueEdge?: number;
}

function normalizeDistribution(values: number[]): number[] {
  const sum = values.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (sum <= 0) return new Array<number>(10).fill(0.1);
  return values.map((v) => Math.max(0, v) / sum);
}

/**
 * Multi-algorithm Matches prediction engine across [25, 50, 100, 200, 500] tick windows:
 * 1. Multi-window Dirichlet-Smoothed Bayesian Empirical Posterior
 * 2. EWMA Short-Term Momentum & Recency Model
 * 3. First-Order Markov Conditional Transition Model (10x10 matrix)
 * 4. Z-Score Multiple-Testing Shrinkage Model
 *
 * Evaluates normalized probabilities (0..9), 95% uncertainty bounds, Expected Value,
 * and applies explicit Signal Filtering to emit SIGNAL or NO_TRADE.
 */
export function runMatchesPredictionEngine(
  params: PredictionEngineParams,
): PredictionEngineOutput {
  const {
    symbol,
    digits,
    latestEpoch,
    payoutMultiplier,
    minSampleSize,
    dataQualityRatio,
    isStale,
    bayesianPriorWeight = 120,
    minModelAgreement = 0.45,
    maxNormalizedEntropy = 1.0,
    requireChiSquareSignificant = false,
    requirePositiveLowerBoundEv = true,
    minExpectedValueEdge = 0.0,
  } = params;

  const now = Date.now();
  const safePayout = Math.max(1.1, payoutMultiplier);
  const breakevenProbability = 1 / safePayout;
  const n = digits.length;
  const latestDigit = n > 0 ? digits[n - 1] : null;
  const windowsAnalyzed = PREDICTION_WINDOWS.filter((w) => n >= w);

  // Per-window empirical frequencies across [25, 50, 100, 200, 500]
  const windowFreqs: Record<number, number[]> = {};
  for (const w of PREDICTION_WINDOWS) {
    const sub = n > w ? digits.slice(-w) : digits;
    const counts = new Array<number>(10).fill(0);
    for (const d of sub) counts[d]++;
    windowFreqs[w] =
      sub.length > 0
        ? counts.map((c) => c / sub.length)
        : new Array<number>(10).fill(0.1);
  }

  // Algorithm 1: Multi-window Dirichlet Bayesian Posterior
  const windowWeights: Array<{ w: number; wt: number }> = [
    { w: 25, wt: 0.15 },
    { w: 50, wt: 0.20 },
    { w: 100, wt: 0.25 },
    { w: 200, wt: 0.25 },
    { w: 500, wt: 0.15 },
  ];
  const priorTotal = clamp(bayesianPriorWeight, 10, 500);
  const rawAlgo1 = DIGITS.map((d) => {
    let weightedEmp = 0;
    let usedWt = 0;
    for (const { w, wt } of windowWeights) {
      if (n >= Math.min(25, w)) {
        weightedEmp += windowFreqs[w][d] * wt;
        usedWt += wt;
      }
    }
    const emp = usedWt > 0 ? weightedEmp / usedWt : 0.1;
    const effectiveN = Math.min(n, 500);
    return (emp * effectiveN + 0.1 * priorTotal) / (effectiveN + priorTotal);
  });
  const algo1 = normalizeDistribution(rawAlgo1);

  // Algorithm 2: EWMA Recency & Short-Term Momentum Model
  const ewmaSlice = n > 200 ? digits.slice(-200) : digits;
  const lambda = 0.975;
  const ewmaScores = new Array<number>(10).fill(0);
  let ewmaWeightSum = 0;
  for (let i = 0; i < ewmaSlice.length; i++) {
    const age = ewmaSlice.length - 1 - i;
    const wt = Math.pow(lambda, age);
    ewmaScores[ewmaSlice[i]] += wt;
    ewmaWeightSum += wt;
  }

  // Fast 25-tick EWMA (lambda=0.92) for explicit short-term momentum velocity vs 200-tick baseline
  const fastSlice = n > 30 ? digits.slice(-30) : digits;
  const fastScores = new Array<number>(10).fill(0);
  let fastSum = 0;
  for (let i = 0; i < fastSlice.length; i++) {
    const age = fastSlice.length - 1 - i;
    const wt = Math.pow(0.92, age);
    fastScores[fastSlice[i]] += wt;
    fastSum += wt;
  }

  const shortTermMomentumArr = DIGITS.map((d) => {
    const fastP = fastSum > 0 ? fastScores[d] / fastSum : 0.1;
    const longP = windowFreqs[200][d];
    return n >= 25 ? fastP - longP : 0;
  });

  const rawAlgo2 = DIGITS.map((d) => {
    const ewmaEmp = ewmaWeightSum > 0 ? ewmaScores[d] / ewmaWeightSum : 0.1;
    const prior = Math.max(8, priorTotal * 0.12);
    return (ewmaEmp * ewmaWeightSum + 0.1 * prior) / (ewmaWeightSum + prior);
  });
  const algo2 = normalizeDistribution(rawAlgo2);

  // Algorithm 3: First-Order Markov Conditional Transition Model (Bayesian smoothed)
  const markovSlice = n > 500 ? digits.slice(-500) : digits;
  const markov = analyzeMarkovTransitions(markovSlice, 500);
  const rawAlgo3 = DIGITS.map((d) => {
    if (latestDigit === null || markovSlice.length < 2) return 0.1;
    const cell = markov.matrix[latestDigit][d];
    const rowN = cell.rowSampleSize;
    if (rowN === 0) return 0.1;
    const priorRow = Math.max(15, Math.round(priorTotal * 0.2));
    return (cell.count + 0.1 * priorRow) / (rowN + priorRow);
  });
  const algo3 = normalizeDistribution(rawAlgo3);

  // Algorithm 4: Z-Score Multiple-Testing Shrinkage Model
  const freq500 = analyzeDigitFrequencies(digits.slice(-500), symbol, 500);
  const rawAlgo4 = DIGITS.map((d) => {
    const stat = freq500.digits[d];
    if (freq500.actualCount < 25) return 0.1;
    const absZ = Math.abs(stat.zScore);
    const shrinkage = absZ <= 1.2 ? 0.1 : clamp((absZ - 1.2) / 2.5, 0.1, 0.85);
    return 0.1 + shrinkage * stat.deviation;
  });
  const algo4 = normalizeDistribution(rawAlgo4);

  const effectiveSample = Math.min(n, 500);
  const stats = runStatisticalTests(digits.slice(-500), 500, 0.05);

  // Ensemble combination weighted higher when entropy is low (dampened toward 0.10 when entropy is high to avoid low-edge signals)
  const rawEnsemble = DIGITS.map(
    (d) =>
      0.35 * algo1[d] +
      0.20 * algo2[d] +
      0.25 * algo3[d] +
      0.20 * algo4[d],
  );
  const entropyPredictionGain = clamp(
    0.35 + 0.65 * stats.confidence.entropyWeight,
    0.35,
    1.0,
  );
  const entropyWeightedEnsemble = DIGITS.map(
    (d) => 0.1 + entropyPredictionGain * (rawEnsemble[d] - 0.1),
  );
  const ensemble = normalizeDistribution(entropyWeightedEnsemble);

  const candidates: DigitPredictionCandidate[] = DIGITS.map((d) => {
    const pEst = ensemble[d];
    const modelVals = [algo1[d], algo2[d], algo3[d], algo4[d]];
    const modelSpread = stdDev(modelVals);
    const modelAgreement = clamp(
      1 - modelSpread / Math.max(0.05, pEst * 0.35),
      0,
      1,
    );

    const pseudoSuccesses = pEst * Math.max(1, effectiveSample);
    const wilsonCI =
      effectiveSample > 0
        ? wilsonConfidenceInterval(pseudoSuccesses, effectiveSample)
        : ([0, 1] as [number, number]);

    const binomSe =
      effectiveSample > 0
        ? Math.sqrt((pEst * (1 - pEst)) / effectiveSample)
        : 0.3;
    const totalSe = Math.sqrt(binomSe * binomSe + modelSpread * modelSpread);

    const ciLow = clamp(Math.min(wilsonCI[0], pEst - 1.96 * totalSe), 0, 1);
    const ciHigh = clamp(Math.max(wilsonCI[1], pEst + 1.96 * totalSe), 0, 1);

    const expectedValuePoint = pEst * safePayout - 1;
    const expectedValueLowerBound = ciLow * safePayout - 1;
    const expectedValueUpperBound = ciHigh * safePayout - 1;

    const w25 = windowFreqs[25][d];
    const w50 = windowFreqs[50][d];
    const w100 = windowFreqs[100][d];
    const w200 = windowFreqs[200][d];
    const w500 = windowFreqs[500][d];
    const activeWVals = PREDICTION_WINDOWS.filter((w) => n >= w).map(
      (w) => windowFreqs[w][d],
    );
    const windowSpread = activeWVals.length >= 2 ? stdDev(activeWVals) : 0.05;
    const windowAgreement = clamp(1 - windowSpread / 0.06, 0, 1);

    const multiWindowProfile: MultiWindowDigitProfile = {
      window25: w25,
      window50: w50,
      window100: w100,
      window200: w200,
      window500: w500,
      windowAgreement,
    };

    // Multi-window rank stability: fraction of active rolling windows where digit d sits in top-3
    const activeWindowKeys = PREDICTION_WINDOWS.filter((w) => n >= w);
    let top3Hits = 0;
    for (const w of activeWindowKeys) {
      const sortedInWin = [...DIGITS].sort(
        (a, b) => windowFreqs[w][b] - windowFreqs[w][a],
      );
      if (sortedInWin.indexOf(d) < 3) top3Hits++;
    }
    const windowRankConsistency =
      activeWindowKeys.length > 0 ? top3Hits / activeWindowKeys.length : 0.3;

    const signalStability = clamp(
      0.4 * windowRankConsistency + 0.35 * windowAgreement + 0.25 * modelAgreement,
      0,
      1,
    );

    return {
      digit: d,
      rank: 0,
      empiricalPosteriorProb: algo1[d],
      ewmaRecencyProb: algo2[d],
      markovConditionalProb: algo3[d],
      zShrinkageProb: algo4[d],
      shortTermMomentum: shortTermMomentumArr[d],
      ensembleProbability: pEst,
      standardError: totalSe,
      confidenceInterval: [Number(ciLow.toFixed(6)), Number(ciHigh.toFixed(6))],
      expectedValuePoint,
      expectedValueLowerBound,
      expectedValueUpperBound,
      edgeOverUniform: pEst - 0.1,
      edgeOverBreakeven: pEst - breakevenProbability,
      modelAgreement,
      signalStability,
      multiWindowProfile,
    };
  });

  candidates.sort((a, b) => {
    const evDiff = b.expectedValuePoint - a.expectedValuePoint;
    if (Math.abs(evDiff) > 1e-6) return evDiff;
    return b.modelAgreement - a.modelAgreement || a.digit - b.digit;
  });
  candidates.forEach((c, idx) => {
    c.rank = idx + 1;
  });

  const top = candidates[0] ?? null;

  // Explicit Signal Filtering Pipeline
  const filterChecks: FilterCheckResult[] = [
    {
      name: 'Feed Freshness',
      passed: !isStale,
      detail: isStale
        ? 'Feed is stale; live ticks have exceeded freshness threshold.'
        : 'Tick stream is fresh and active.',
    },
    {
      name: 'Minimum Sample',
      passed: n >= minSampleSize,
      detail:
        n >= minSampleSize
          ? `${n} ticks meets minimum ${minSampleSize}.`
          : `Insufficient sample (${n}/${minSampleSize} ticks).`,
    },
    {
      name: 'Precision Quality',
      passed: dataQualityRatio >= 0.9,
      detail: `${(dataQualityRatio * 100).toFixed(0)}% verified precision (floor 90%).`,
    },
    {
      name: 'Entropy Ceiling',
      passed: n === 0 ? false : stats.entropy.normalized <= maxNormalizedEntropy,
      detail: `Normalized entropy ${(stats.entropy.normalized * 100).toFixed(2)}% (weight ${(stats.confidence.entropyWeight * 100).toFixed(0)}%, Confidence ${stats.confidence.score.toFixed(1)}/100).`,
    },
    {
      name: 'Chi-Square Filter',
      passed: !requireChiSquareSignificant || stats.chiSquare.significantAtAlpha,
      detail: requireChiSquareSignificant
        ? `Chi-square p=${stats.chiSquare.pValue.toFixed(4)} (${stats.chiSquare.significantAtAlpha ? 'significant' : 'not significant'}).`
        : `Advisory p=${stats.chiSquare.pValue.toFixed(4)} (strict filter off).`,
    },
    {
      name: 'Model Agreement',
      passed: Boolean(top && top.modelAgreement >= minModelAgreement),
      detail: top
        ? `${(top.modelAgreement * 100).toFixed(0)}% agreement across 4 models (min ${(minModelAgreement * 100).toFixed(0)}%).`
        : 'No candidate evaluated.',
    },
    {
      name: 'Point EV > Edge',
      passed: Boolean(top && top.expectedValuePoint > minExpectedValueEdge),
      detail: top
        ? `Point EV ${(top.expectedValuePoint * 100).toFixed(2)}% vs floor ${(minExpectedValueEdge * 100).toFixed(2)}%.`
        : 'No EV available.',
    },
    {
      name: '95% Lower-Bound EV',
      passed: Boolean(
        !requirePositiveLowerBoundEv || (top && top.expectedValueLowerBound > 0),
      ),
      detail: top
        ? `95% LB EV ${(top.expectedValueLowerBound * 100).toFixed(2)}% (${requirePositiveLowerBoundEv ? 'must be > 0%' : 'advisory'}).`
        : 'No EV bound available.',
    },
  ];

  const gateReasons = filterChecks
    .filter((f) => !f.passed)
    .map((f) => `${f.name}: ${f.detail}`);

  const recommendation = gateReasons.length === 0 && top ? 'SIGNAL' : 'NO_TRADE';

  const supportingReasons: string[] = [];
  if (top) {
    supportingReasons.push(
      `Top ranked Digit ${top.digit}: Ensemble ${(top.ensembleProbability * 100).toFixed(2)}% (95% CI [${(top.confidenceInterval[0] * 100).toFixed(2)}%, ${(top.confidenceInterval[1] * 100).toFixed(2)}%]).`,
    );
    supportingReasons.push(
      `Expected Value at ${safePayout.toFixed(2)}x payout: ${(top.expectedValuePoint * 100).toFixed(2)}% per stake (Lower Bound: ${(top.expectedValueLowerBound * 100).toFixed(2)}%).`,
    );
    supportingReasons.push(
      `Short-term momentum ${top.shortTermMomentum >= 0 ? '+' : ''}${(top.shortTermMomentum * 100).toFixed(2)}% · Model agreement ${(top.modelAgreement * 100).toFixed(0)}% · Window agreement ${(top.multiWindowProfile.windowAgreement * 100).toFixed(0)}%.`,
    );
  }

  const uncertaintySummary = top
    ? `At ${safePayout.toFixed(2)}x payout, break-even probability is ${(breakevenProbability * 100).toFixed(2)}%. Top Digit ${top.digit} standard error is +/-${(top.standardError * 100).toFixed(2)}% across ${n} ticks.`
    : 'Awaiting ticks to quantify probability uncertainty.';

  return {
    symbol,
    sampleSize: n,
    windowsAnalyzed: [...windowsAnalyzed],
    latestDigit,
    latestEpoch,
    payoutMultiplier: safePayout,
    breakevenProbability,
    normalizedEntropy: stats.entropy.normalized,
    chiSquarePValue: stats.chiSquare.pValue,
    recentFrequencyStdDev: stats.confidence.frequencyStdDev,
    entropyWeight: stats.confidence.entropyWeight,
    confidenceScore: stats.confidence.score,
    topSignalStability: top?.signalStability ?? 0,
    recommendation,
    recommendedDigit: recommendation === 'SIGNAL' && top ? top.digit : null,
    topCandidate: top,
    candidates,
    filterChecks,
    gateReasons,
    supportingReasons,
    uncertaintySummary,
    generatedAt: now,
  };
}
