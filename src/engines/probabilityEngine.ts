import {
  DIGITS,
  type Digit,
  type FrequencyAnalysisResult,
  type MarkovAnalysisResult,
  type MatchesDiffersCandidate,
  type PatternAnalysisResult,
  type SignalMode,
  type SignalScoreBreakdown,
  type SignalThresholds,
  type SignalWeights,
  type StatisticalTestsResult,
} from '../types/quant';
import { clamp, wilsonConfidenceInterval } from '../utils/math';

export interface CandidateEvaluationInput {
  mode: SignalMode;
  frequency: FrequencyAnalysisResult;
  markov: MarkovAnalysisResult;
  patterns: PatternAnalysisResult;
  stats: StatisticalTestsResult;
  weights: SignalWeights;
  thresholds: SignalThresholds;
  dataQualityRatio: number; // 0..1 fraction of exact precision valid ticks
  isStale: boolean;
}

function sensitivityMultiplier(s: SignalThresholds['sensitivity']): number {
  if (s === 'conservative') return 0.85;
  if (s === 'sensitive') return 1.15;
  return 1.0;
}

export function evaluateMatchesDiffersCandidates(
  input: CandidateEvaluationInput,
): MatchesDiffersCandidate[] {
  const {
    mode,
    frequency,
    markov,
    patterns,
    stats,
    weights,
    thresholds,
    dataQualityRatio,
    isStale,
  } = input;

  const n = frequency.actualCount;
  const latestDigit = frequency.latestDigit;
  const uniformBaseline = mode === 'MATCHES' ? 0.1 : 0.9;
  const mult = sensitivityMultiplier(thresholds.sensitivity);

  // Normalize weights to sum to 1
  const weightSum =
    weights.historicalFrequency +
    weights.markovTransition +
    weights.multiWindowConsistency +
    weights.sequentialPatterns +
    weights.statisticalReliability +
    weights.dataQualityStability;
  const norm = weightSum > 0 ? weightSum : 1;

  const wFreq = weights.historicalFrequency / norm;
  const wMarkov = weights.markovTransition / norm;
  const wMulti = weights.multiWindowConsistency / norm;
  const wPattern = weights.sequentialPatterns / norm;
  const wStat = weights.statisticalReliability / norm;
  const wQual = weights.dataQualityStability / norm;

  const candidates: MatchesDiffersCandidate[] = DIGITS.map((digit: Digit) => {
    const dStat = frequency.digits[digit];
    const observedMatchesFreq = dStat.frequency;
    const observedDiffersFreq = n > 0 ? 1 - observedMatchesFreq : 0;

    // Conditional transition from latest digit
    let conditionalTransitionProb: number | null = null;
    let conditionalRowSampleSize = 0;
    if (latestDigit !== null && n >= 2) {
      const cell = markov.matrix[latestDigit][digit];
      conditionalRowSampleSize = cell.rowSampleSize;
      if (cell.rowSampleSize > 0) {
        conditionalTransitionProb =
          mode === 'MATCHES' ? cell.probability : 1 - cell.probability;
      }
    }

    // Regularized Bayesian posterior probability estimate (Dirichlet prior alpha=10 for 10%)
    const priorWeight = 20;
    const priorMean = uniformBaseline;
    const obsSuccesses = mode === 'MATCHES' ? dStat.count : n - dStat.count;
    const empiricalEstimate =
      n > 0 ? (obsSuccesses + priorWeight * priorMean) / (n + priorWeight) : uniformBaseline;

    // Blend Markov conditional softly when row sample size is meaningful
    let estimatedProbability = empiricalEstimate;
    if (conditionalTransitionProb !== null && conditionalRowSampleSize >= 10) {
      const condBlend = clamp(conditionalRowSampleSize / 100, 0, 0.25);
      estimatedProbability =
        (1 - condBlend) * empiricalEstimate + condBlend * conditionalTransitionProb;
    }

    const confidenceInterval = wilsonConfidenceInterval(obsSuccesses, n);

    // 1. Historical Frequency Score (0..100)
    // Positive evidence when Matches frequency > 10% OR Differs frequency > 90% (i.e. digit is suppressed)
    let rawFreqEvidence = 0;
    if (n > 0) {
      if (mode === 'MATCHES') {
        const edge = Math.max(0, observedMatchesFreq - 0.1);
        rawFreqEvidence = clamp((edge / 0.08) * 100 * mult, 0, 100);
      } else {
        const edge = Math.max(0, observedDiffersFreq - 0.9);
        rawFreqEvidence = clamp((edge / 0.07) * 100 * mult, 0, 100);
      }
    }

    // 2. Markov Transition Score (0..100)
    let rawMarkovScore = 40; // neutral baseline if transition sample small
    if (conditionalTransitionProb !== null && conditionalRowSampleSize >= 5) {
      const condEdge =
        mode === 'MATCHES'
          ? Math.max(0, conditionalTransitionProb - 0.1) / 0.1
          : Math.max(0, conditionalTransitionProb - 0.9) / 0.08;
      const rowConfidence = clamp(conditionalRowSampleSize / 25, 0.2, 1);
      rawMarkovScore = clamp(
        (35 + condEdge * 65 * mult) * rowConfidence +
          markov.multiWindowConsistency * 20,
        0,
        100,
      );
    } else {
      rawMarkovScore = clamp(markov.multiWindowConsistency * 50, 0, 100);
    }

    // 3. Multi-window consistency Score (0..100)
    const directionalAligned =
      mode === 'MATCHES'
        ? dStat.frequency >= 0.1
        : dStat.frequency <= 0.1;
    const multiWindowConsistencyScore = clamp(
      (directionalAligned ? dStat.multiWindowConsistency : dStat.multiWindowConsistency * 0.45) *
        100,
      0,
      100,
    );

    // 4. Sequential Pattern Score (0..100)
    let sequentialPatternScore = 50;
    if (n >= 20) {
      if (mode === 'MATCHES') {
        const repeatFactor = clamp(patterns.consecutiveRepeatRate / 0.15, 0, 1);
        const momentumBonus = dStat.currentStreak > 0 ? 15 : 0;
        sequentialPatternScore = clamp(45 + repeatFactor * 40 + momentumBonus, 0, 100);
      } else {
        // For Differs, avoid digits currently spiking on a repeat streak unless suppressed overall
        const nonRepeatStability = clamp(
          1 - Math.abs(patterns.consecutiveRepeatRate - 0.1) / 0.1,
          0,
          1,
        );
        const streakPenalty = dStat.currentStreak >= 2 ? 25 : 0;
        sequentialPatternScore = clamp(
          55 + nonRepeatStability * 35 - streakPenalty,
          0,
          100,
        );
      }
    }

    // 5. Statistical Reliability Score (0..100)
    const sampleFactor = clamp(n / Math.max(200, thresholds.minSampleSize * 2), 0, 1);
    const chiSupport =
      stats.sampleSufficiency.sufficientForChiSquare
        ? clamp(1 - stats.chiSquare.pValue, 0.2, 1)
        : 0.25;
    const ciWidth = confidenceInterval[1] - confidenceInterval[0];
    const precisionFactor = clamp(1 - ciWidth / 0.25, 0, 1);
    const statisticalReliabilityScore = clamp(
      (0.55 * sampleFactor + 0.25 * precisionFactor + 0.2 * chiSupport) * 100,
      0,
      100,
    );

    // 6. Data Quality & Stability Score (0..100)
    const stalePenalty = isStale ? 0 : 1;
    const dataQualityScore = clamp(
      dataQualityRatio * stalePenalty * (n >= thresholds.minSampleSize ? 100 : (n / thresholds.minSampleSize) * 70),
      0,
      100,
    );

    const breakdown: SignalScoreBreakdown = {
      historicalFrequencyScore: Number(rawFreqEvidence.toFixed(1)),
      markovTransitionScore: Number(rawMarkovScore.toFixed(1)),
      multiWindowConsistencyScore: Number(multiWindowConsistencyScore.toFixed(1)),
      sequentialPatternScore: Number(sequentialPatternScore.toFixed(1)),
      statisticalReliabilityScore: Number(statisticalReliabilityScore.toFixed(1)),
      dataQualityScore: Number(dataQualityScore.toFixed(1)),
    };

    let analyticalScore =
      breakdown.historicalFrequencyScore * wFreq +
      breakdown.markovTransitionScore * wMarkov +
      breakdown.multiWindowConsistencyScore * wMulti +
      breakdown.sequentialPatternScore * wPattern +
      breakdown.statisticalReliabilityScore * wStat +
      breakdown.dataQualityScore * wQual;

    if (thresholds.requireMultiWindowConfirmation && dStat.multiWindowConsistency < 0.5) {
      analyticalScore *= 0.85;
    }
    if (n < thresholds.minSampleSize) {
      analyticalScore = Math.min(analyticalScore, 49);
    }
    if (isStale) {
      analyticalScore = Math.min(analyticalScore, 40);
    }

    analyticalScore = Number(clamp(analyticalScore, 0, 100).toFixed(1));

    const evidenceClass = classifyEvidenceScore(analyticalScore);

    const supportingEvidence: string[] = [];
    if (mode === 'MATCHES') {
      supportingEvidence.push(
        `Observed Matches rate ${(observedMatchesFreq * 100).toFixed(1)}% vs 10.0% uniform baseline (n=${n}).`,
      );
    } else {
      supportingEvidence.push(
        `Observed Differs rate ${(observedDiffersFreq * 100).toFixed(1)}% vs 90.0% uniform baseline (digit ${digit} frequency ${(observedMatchesFreq * 100).toFixed(1)}%).`,
      );
    }
    if (conditionalTransitionProb !== null && latestDigit !== null) {
      supportingEvidence.push(
        `Markov P(${mode === 'MATCHES' ? digit : `!${digit}`} | last=${latestDigit}) = ${(conditionalTransitionProb * 100).toFixed(1)}% across ${conditionalRowSampleSize} transitions.`,
      );
    }
    supportingEvidence.push(
      `Multi-window directional consistency: ${(dStat.multiWindowConsistency * 100).toFixed(0)}%.`,
    );

    const riskWarnings: string[] = [];
    if (n < thresholds.minSampleSize) {
      riskWarnings.push(
        `Sample size (${n}) below configured minimum (${thresholds.minSampleSize}).`,
      );
    }
    if (isStale) {
      riskWarnings.push('Feed is stale; incoming tick age exceeds freshness threshold.');
    }
    if (!stats.chiSquare.significantAtAlpha && n >= 50) {
      riskWarnings.push(
        `Overall Chi-square p=${stats.chiSquare.pValue.toFixed(3)} >= ${thresholds.significanceAlpha}; distribution does not reject uniformity.`,
      );
    }
    if (conditionalRowSampleSize < 15) {
      riskWarnings.push(
        `Limited conditional transition sample (${conditionalRowSampleSize} rows for digit ${latestDigit ?? '—'}).`,
      );
    }
    riskWarnings.push(
      'Analytical evidence score measures historical statistical structure, not winning probability.',
    );

    const historicalConsistency = dStat.multiWindowConsistency;
    const modelReliability = clamp(statisticalReliabilityScore / 100, 0, 1);

    return {
      digit,
      mode,
      observedMatchesFreq,
      observedDiffersFreq,
      uniformBaseline,
      estimatedProbability,
      confidenceInterval,
      conditionalTransitionProb,
      conditionalRowSampleSize,
      sampleSize: n,
      historicalConsistency,
      modelReliability,
      analyticalScore,
      breakdown,
      evidenceClass,
      supportingEvidence,
      riskWarnings,
    };
  });

  return candidates.sort((a, b) => b.analyticalScore - a.analyticalScore || a.digit - b.digit);
}

export function classifyEvidenceScore(
  score: number,
): MatchesDiffersCandidate['evidenceClass'] {
  if (score >= 85) return 'STRONG_EVIDENCE';
  if (score >= 70) return 'MODERATE_EVIDENCE';
  if (score >= 55) return 'WEAK_EVIDENCE';
  return 'INSUFFICIENT_EVIDENCE';
}

export function evidenceClassToLabel(
  cls: MatchesDiffersCandidate['evidenceClass'] | 'NO_SIGNAL',
): string {
  switch (cls) {
    case 'STRONG_EVIDENCE':
      return 'Strong analytical evidence';
    case 'MODERATE_EVIDENCE':
      return 'Moderate analytical evidence';
    case 'WEAK_EVIDENCE':
      return 'Weak analytical evidence';
    case 'INSUFFICIENT_EVIDENCE':
      return 'Insufficient evidence';
    case 'NO_SIGNAL':
      return 'NO SIGNAL';
  }
}
