import type { AnalysisWindow } from '../config/markets';
import type { FeedMode } from './market';

export type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const DIGITS: readonly Digit[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export type DigitTemperature = 'HOT' | 'COLD' | 'OVERDUE' | 'NEUTRAL';

export interface DigitStats {
  digit: Digit;
  count: number;
  frequency: number; // 0..1
  percentage: number; // 0..100
  expectedFrequency: number; // 0.1
  deviation: number; // frequency - 0.1
  relativeDeviation: number; // (frequency - 0.1) / 0.1
  zScore: number;
  lastOccurrenceIndex: number | null; // 0 = oldest in window, N-1 = latest
  ticksSinceLast: number; // 0 if latest tick is this digit
  averageInterval: number | null;
  currentStreak: number;
  longestStreak: number;
  rollingFrequencyShort: number; // last min(25, N)
  multiWindowConsistency: number; // 0..1 across windows
  classification: DigitTemperature;
  classificationEvidence: string;
  classificationLimitation: string;
  wilsonCI: [number, number]; // [lower, upper] for 95%
}

export interface FrequencyAnalysisResult {
  symbol: string;
  windowSize: number;
  actualCount: number;
  digits: DigitStats[];
  mostFrequent: DigitStats[];
  leastFrequent: DigitStats[];
  longestOverdue: DigitStats[];
  chiSquareStat: number;
  chiSquarePValue: number;
  entropyBits: number;
  normalizedEntropy: number; // 0..1
  latestDigit: Digit | null;
  computedAt: number;
}

export interface MarkovTransitionCell {
  from: Digit;
  to: Digit;
  count: number;
  probability: number; // P(to | from)
  expectedProbability: number; // 0.10
  lift: number; // probability / 0.10
  rowSampleSize: number;
}

export interface MarkovAnalysisResult {
  sampleSize: number;
  transitionCount: number;
  matrix: MarkovTransitionCell[][]; // 10 x 10
  topTransitions: MarkovTransitionCell[];
  rareTransitions: MarkovTransitionCell[];
  rowSampleSufficiency: number[]; // length 10, count per 'from' digit
  isSufficient: boolean;
  multiWindowConsistency: number; // 0..1
  cramersV: number;
}

export interface SequenceCluster {
  sequence: string;
  count: number;
  expectedRandomCount: number;
  ratio: number;
}

export interface PatternAnalysisResult {
  sampleSize: number;
  consecutiveRepeatCount: number;
  consecutiveRepeatRate: number; // expected ~0.10
  alternatingRunCount: number; // A-B-A-B runs >= 3
  currentRepeatStreak: { digit: Digit | null; length: number };
  longestRepeatStreak: { digit: Digit | null; length: number };
  oddCount: number;
  evenCount: number;
  oddRatio: number;
  currentOddEvenStreak: { parity: 'ODD' | 'EVEN' | null; length: number };
  highCount: number; // 5..9
  lowCount: number; // 0..4
  highRatio: number;
  currentHighLowStreak: { band: 'HIGH' | 'LOW' | null; length: number };
  repeatedShortSequences: SequenceCluster[]; // length 2 and 3 sequences
  patternRegularityScore: number; // 0..1 descriptive index
}

export interface StatisticalTestsResult {
  sampleSize: number;
  chiSquare: {
    statistic: number;
    degreesOfFreedom: number;
    pValue: number;
    significantAtAlpha: boolean;
    alpha: number;
    bonferroniAlpha: number;
    interpretation: string;
  };
  entropy: {
    shannonBits: number;
    maxBits: number; // log2(10) = 3.3219
    normalized: number; // 0..1
    redundancy: number; // 1 - normalized
  };
  autocorrelation: {
    lag1: number;
    lag2: number;
    lag1ZScore: number;
    significantSerialDependence: boolean;
    interpretation: string;
  };
  sampleSufficiency: {
    sufficientForBasicFreq: boolean;
    sufficientForChiSquare: boolean; // min expected >= 5 => N >= 50
    sufficientForMarkov: boolean; // N >= 200
    statusLabel: 'INSUFFICIENT' | 'MODERATE' | 'ADEQUATE' | 'HIGH';
    limitations: string[];
  };
  confidence: {
    score: number; // 0..100 weighted by recent digit frequency stdDev & inverse entropy
    frequencyStdDev: number; // stdDev of recent digit frequencies p0..p9
    expectedUniformStdDev: number; // sqrt(0.1 * 0.9 / recentN)
    stdDevExcessRatio: number; // frequencyStdDev / expectedUniformStdDev
    entropyWeight: number; // 0.15..1.0 higher when entropy is low to avoid low-edge signals
    isLowEdgeRegime: boolean; // true when entropy is high or dispersion is near uniform
    interpretation: string;
  };
}

export type SignalMode = 'MATCHES' | 'DIFFERS';
export type SignalSensitivity = 'conservative' | 'balanced' | 'sensitive';

export interface SignalWeights {
  historicalFrequency: number;
  markovTransition: number;
  multiWindowConsistency: number;
  sequentialPatterns: number;
  statisticalReliability: number;
  dataQualityStability: number;
}

export interface SignalThresholds {
  minSampleSize: number;
  significanceAlpha: number;
  sensitivity: SignalSensitivity;
  requireMultiWindowConfirmation: boolean;
  minEvidenceScore: number;
}

export interface SignalScoreBreakdown {
  historicalFrequencyScore: number;
  markovTransitionScore: number;
  multiWindowConsistencyScore: number;
  sequentialPatternScore: number;
  statisticalReliabilityScore: number;
  dataQualityScore: number;
}

export interface MatchesDiffersCandidate {
  digit: Digit;
  mode: SignalMode;
  observedMatchesFreq: number;
  observedDiffersFreq: number;
  uniformBaseline: number; // 0.10 for MATCHES, 0.90 for DIFFERS
  estimatedProbability: number;
  confidenceInterval: [number, number];
  conditionalTransitionProb: number | null;
  conditionalRowSampleSize: number;
  sampleSize: number;
  historicalConsistency: number; // 0..1
  modelReliability: number; // 0..1
  analyticalScore: number; // 0..100
  breakdown: SignalScoreBreakdown;
  evidenceClass:
    | 'STRONG_EVIDENCE'
    | 'MODERATE_EVIDENCE'
    | 'WEAK_EVIDENCE'
    | 'INSUFFICIENT_EVIDENCE';
  supportingEvidence: string[];
  riskWarnings: string[];
}

export interface AnalyticalSignal {
  hasSignal: boolean;
  noSignalReason?: string;
  symbol: string;
  mode: SignalMode;
  targetDigit: Digit | null;
  analyticalScore: number; // 0..100
  evidenceClass:
    | 'STRONG_EVIDENCE'
    | 'MODERATE_EVIDENCE'
    | 'WEAK_EVIDENCE'
    | 'INSUFFICIENT_EVIDENCE'
    | 'NO_SIGNAL';
  evidenceLabel: string;
  estimatedProbability: number | null;
  uniformBaseline: number;
  confidenceInterval: [number, number] | null;
  supportingEvidence: string[];
  riskWarnings: string[];
  sampleSize: number;
  windowSize: AnalysisWindow;
  breakdown: SignalScoreBreakdown | null;
  candidates: MatchesDiffersCandidate[];
  timestamp: number;
  source: FeedMode;
}

export interface ScannerMarketEntry {
  symbol: string;
  displayName: string;
  sampleCount: number;
  latestPrice: string | null;
  latestDigit: Digit | null;
  lastTickAt: number | null;
  isStale: boolean;
  hasSufficientData: boolean;
  chiSquarePValue: number | null;
  normalizedEntropy: number | null;
  frequencyStdDev: number | null;
  entropyWeight: number | null;
  confidenceScore: number; // 0..100
  isLowEdgeRegime: boolean;
  bestStrategyLabel: string;
  recommendedAction: string;
  bestMatchesCandidate: MatchesDiffersCandidate | null;
  bestDiffersCandidate: MatchesDiffersCandidate | null;
  topSignal: AnalyticalSignal | null;
  distributionShiftDetected: boolean;
  rankScore: number;
  statusNote: string;
}

export interface ScanSnapshot {
  id: string;
  timestamp: number;
  marketsScanned: number;
  activeSignalsCount: number;
  topSymbol: string | null;
  topScore: number;
  source: FeedMode;
}

export type BacktestStrategy = 'EVIDENCE_SCORE' | 'ENSEMBLE_EV';

export interface BacktestConfig {
  symbol: string;
  strategy?: BacktestStrategy;
  mode: SignalMode;
  targetDigit: Digit | 'AUTO_BEST';
  windowSize: AnalysisWindow;
  minSampleSize: number;
  minScoreThreshold: number;
  payoutMultiplier?: number;
  trainRatio: number; // e.g., 0.7 for walk-forward/out-of-sample split
  totalTicksToFetch: number;
  stepSize: number; // evaluate every k ticks
}

export interface BacktestObservation {
  index: number;
  epoch: number;
  actualDigit: Digit;
  predictedMode: SignalMode;
  targetDigit: Digit;
  analyticalScore: number;
  estimatedProbability: number;
  expectedValue?: number;
  pnlUnits?: number;
  hit: boolean;
  isOutOfSample: boolean;
}

export interface BacktestReport {
  config: BacktestConfig;
  source: FeedMode;
  totalTicksLoaded: number;
  totalObservationsEvaluated: number;
  totalAnalyticalSignals: number;
  noSignalSteps: number;
  matchesSignals: number;
  differsSignals: number;
  matchesHitRate: number | null;
  differsHitRate: number | null;
  overallHitRate: number | null;
  baselineHitRate: number; // 0.10 or 0.90
  hitRateConfidenceInterval: [number, number] | null;
  brierScore: number | null;
  logLoss: number | null;
  maxConsecutiveMisses: number;
  maxDrawdownUnits: number;
  outOfSampleMaxDrawdownUnits: number;
  inSampleHitRate: number | null;
  outOfSampleHitRate: number | null;
  outOfSampleSignals: number;
  inSamplePnlUnits?: number;
  outOfSamplePnlUnits?: number;
  observations: BacktestObservation[];
  windowBreakdown: Array<{
    segment: string;
    signals: number;
    hitRate: number;
  }>;
  limitations: string[];
  generatedAt: number;
}

export type PredictionRecommendation = 'SIGNAL' | 'NO_TRADE';

export interface MultiWindowDigitProfile {
  window25: number;
  window50: number;
  window100: number;
  window200: number;
  window500: number;
  windowAgreement: number; // 0..1
}

export interface SignalFilterConfig {
  minModelAgreement: number; // 0..1
  maxNormalizedEntropy: number; // 0..1
  requireChiSquareSignificant: boolean;
  requirePositiveLowerBoundEv: boolean;
  minExpectedValueEdge: number; // e.g. 0.00
  bayesianPriorWeight: number; // e.g. 120
}

export interface FilterCheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface DigitPredictionCandidate {
  digit: Digit;
  rank: number;
  // Individual algorithm probability estimates (0..1)
  empiricalPosteriorProb: number;
  ewmaRecencyProb: number;
  markovConditionalProb: number;
  zShrinkageProb: number;
  shortTermMomentum: number; // EWMA_fast - long_window baseline velocity
  // Combined normalized ensemble probability (sums to 1.0 across 0..9)
  ensembleProbability: number;
  standardError: number;
  confidenceInterval: [number, number]; // 95% credible/Wilson interval
  // Expected Value metrics per 1.00 unit stake at configured payoutMultiplier
  expectedValuePoint: number;
  expectedValueLowerBound: number;
  expectedValueUpperBound: number;
  edgeOverUniform: number; // ensembleProbability - 0.10
  edgeOverBreakeven: number; // ensembleProbability - (1 / payoutMultiplier)
  modelAgreement: number; // 0..1 across the 4 algorithms
  signalStability: number; // 0..1 combined multi-window rank & model stability
  multiWindowProfile: MultiWindowDigitProfile;
}

export interface PredictionEngineOutput {
  symbol: string;
  sampleSize: number;
  windowsAnalyzed: number[]; // subset of [25, 50, 100, 200, 500] available
  latestDigit: Digit | null;
  latestEpoch: number | null;
  payoutMultiplier: number;
  breakevenProbability: number; // 1 / payoutMultiplier
  normalizedEntropy: number;
  chiSquarePValue: number;
  recentFrequencyStdDev: number;
  entropyWeight: number;
  confidenceScore: number; // 0..100 based on recent frequency stdDev & low-entropy weighting
  topSignalStability: number; // 0..1
  recommendation: PredictionRecommendation;
  recommendedDigit: Digit | null;
  topCandidate: DigitPredictionCandidate | null;
  candidates: DigitPredictionCandidate[]; // sorted rank 1..10
  filterChecks: FilterCheckResult[];
  gateReasons: string[];
  supportingReasons: string[];
  uncertaintySummary: string;
  generatedAt: number;
}

export interface RecordedPrediction {
  id: string;
  symbol: string;
  source: FeedMode;
  baseTickId: string;
  baseEpoch: number;
  recordedAt: number;
  sampleSize: number;
  recommendation: PredictionRecommendation;
  targetDigit: Digit;
  estimatedProbability: number;
  confidenceInterval: [number, number];
  expectedValue: number;
  payoutMultiplier: number;
  status: 'PENDING' | 'SETTLED';
  actualDigit?: Digit;
  settledEpoch?: number;
  settledAt?: number;
  hit?: boolean;
  pnlUnits?: number; // +(payoutMultiplier - 1) if hit, -1 if miss (for SIGNAL); counterfactual tracked separately
}

export interface PredictionPerformanceMetrics {
  totalRecorded: number;
  settledCount: number;
  pendingCount: number;
  signalCount: number;
  noTradeCount: number;
  signalHits: number;
  signalHitRate: number | null;
  noTradeCounterfactualHitRate: number | null;
  overallHitRate: number | null;
  cumulativeSignalPnl: number;
  peakSignalPnl: number;
  currentDrawdownUnits: number;
  maxDrawdownUnits: number;
  averageSignalEv: number | null;
  meanPredictedProbability: number | null;
  calibrationGap: number | null; // actualHitRate - meanPredictedProbability
  brierScore: number | null;
  logLoss: number | null;
  currentWinStreak: number;
  longestWinStreak: number;
  longestLossStreak: number;
}

