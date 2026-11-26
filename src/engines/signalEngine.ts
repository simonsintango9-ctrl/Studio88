import type { AnalysisWindow } from '../config/markets';
import type { FeedMode } from '../types/market';
import type {
  AnalyticalSignal,
  Digit,
  SignalMode,
  SignalThresholds,
  SignalWeights,
} from '../types/quant';
import { analyzeDigitFrequencies } from './frequencyEngine';
import { analyzeMarkovTransitions } from './markovEngine';
import { analyzeSequentialPatterns } from './patternEngine';
import {
  evaluateMatchesDiffersCandidates,
  evidenceClassToLabel,
} from './probabilityEngine';
import { runStatisticalTests } from './statisticalTests';

export interface SignalGenerationParams {
  symbol: string;
  digits: Digit[];
  windowSize: AnalysisWindow;
  mode: SignalMode;
  targetDigit: Digit | 'AUTO_BEST';
  weights: SignalWeights;
  thresholds: SignalThresholds;
  dataQualityRatio: number;
  isStale: boolean;
  source: FeedMode;
}

export function generateAnalyticalSignal(params: SignalGenerationParams): AnalyticalSignal {
  const {
    symbol,
    digits,
    windowSize,
    mode,
    targetDigit,
    weights,
    thresholds,
    dataQualityRatio,
    isStale,
    source,
  } = params;

  const now = Date.now();
  const uniformBaseline = mode === 'MATCHES' ? 0.1 : 0.9;
  const slice = digits.length > windowSize ? digits.slice(-windowSize) : digits;
  const sampleSize = slice.length;

  const frequency = analyzeDigitFrequencies(slice, symbol, windowSize);
  const markov = analyzeMarkovTransitions(slice, windowSize);
  const patterns = analyzeSequentialPatterns(slice, windowSize);
  const stats = runStatisticalTests(slice, windowSize, thresholds.significanceAlpha);

  const candidates = evaluateMatchesDiffersCandidates({
    mode,
    frequency,
    markov,
    patterns,
    stats,
    weights,
    thresholds,
    dataQualityRatio,
    isStale,
  });

  const selectedCandidate =
    targetDigit === 'AUTO_BEST'
      ? candidates[0]
      : candidates.find((c) => c.digit === targetDigit) ?? candidates[0];

  // Explicit NO SIGNAL guards
  if (isStale) {
    return {
      hasSignal: false,
      noSignalReason: 'Feed is stale. Live tick stream has exceeded freshness threshold.',
      symbol,
      mode,
      targetDigit: null,
      analyticalScore: 0,
      evidenceClass: 'NO_SIGNAL',
      evidenceLabel: 'NO SIGNAL',
      estimatedProbability: null,
      uniformBaseline,
      confidenceInterval: null,
      supportingEvidence: [],
      riskWarnings: ['No signal emitted while tick data is stale.'],
      sampleSize,
      windowSize,
      breakdown: null,
      candidates,
      timestamp: now,
      source,
    };
  }

  if (sampleSize < thresholds.minSampleSize) {
    return {
      hasSignal: false,
      noSignalReason: `Insufficient tick history (${sampleSize}/${thresholds.minSampleSize} minimum required).`,
      symbol,
      mode,
      targetDigit: null,
      analyticalScore: 0,
      evidenceClass: 'NO_SIGNAL',
      evidenceLabel: 'NO SIGNAL',
      estimatedProbability: null,
      uniformBaseline,
      confidenceInterval: null,
      supportingEvidence: [],
      riskWarnings: [
        `Collecting sample: ${sampleSize} of ${thresholds.minSampleSize} minimum ticks available.`,
      ],
      sampleSize,
      windowSize,
      breakdown: null,
      candidates,
      timestamp: now,
      source,
    };
  }

  if (dataQualityRatio < 0.8) {
    return {
      hasSignal: false,
      noSignalReason: `Data quality ratio (${(dataQualityRatio * 100).toFixed(0)}%) is below 80% reliability floor.`,
      symbol,
      mode,
      targetDigit: null,
      analyticalScore: 0,
      evidenceClass: 'NO_SIGNAL',
      evidenceLabel: 'NO SIGNAL',
      estimatedProbability: null,
      uniformBaseline,
      confidenceInterval: null,
      supportingEvidence: [],
      riskWarnings: ['Too many ticks failed precision verification.'],
      sampleSize,
      windowSize,
      breakdown: null,
      candidates,
      timestamp: now,
      source,
    };
  }

  if (!selectedCandidate || selectedCandidate.analyticalScore < thresholds.minEvidenceScore) {
    return {
      hasSignal: false,
      noSignalReason: `Top candidate score (${selectedCandidate?.analyticalScore.toFixed(1) ?? '0.0'}) is below minimum evidence threshold (${thresholds.minEvidenceScore}).`,
      symbol,
      mode,
      targetDigit: selectedCandidate?.digit ?? null,
      analyticalScore: selectedCandidate?.analyticalScore ?? 0,
      evidenceClass: 'NO_SIGNAL',
      evidenceLabel: 'NO SIGNAL',
      estimatedProbability: selectedCandidate?.estimatedProbability ?? null,
      uniformBaseline,
      confidenceInterval: selectedCandidate?.confidenceInterval ?? null,
      supportingEvidence: selectedCandidate?.supportingEvidence ?? [],
      riskWarnings: selectedCandidate?.riskWarnings ?? [
        'Distribution closely matches uniform baseline; no statistical signal warranted.',
      ],
      sampleSize,
      windowSize,
      breakdown: selectedCandidate?.breakdown ?? null,
      candidates,
      timestamp: now,
      source,
    };
  }

  return {
    hasSignal: true,
    symbol,
    mode,
    targetDigit: selectedCandidate.digit,
    analyticalScore: selectedCandidate.analyticalScore,
    evidenceClass: selectedCandidate.evidenceClass,
    evidenceLabel: evidenceClassToLabel(selectedCandidate.evidenceClass),
    estimatedProbability: selectedCandidate.estimatedProbability,
    uniformBaseline,
    confidenceInterval: selectedCandidate.confidenceInterval,
    supportingEvidence: selectedCandidate.supportingEvidence,
    riskWarnings: selectedCandidate.riskWarnings,
    sampleSize,
    windowSize,
    breakdown: selectedCandidate.breakdown,
    candidates,
    timestamp: now,
    source,
  };
}
