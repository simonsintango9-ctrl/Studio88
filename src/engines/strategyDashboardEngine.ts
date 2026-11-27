import type { TickRecord } from '../types/market';
import type {
  AnalyticalSignal,
  Digit,
  FrequencyAnalysisResult,
  PatternAnalysisResult,
  PredictionEngineOutput,
} from '../types/quant';
import { clamp, normalTwoTailedPValue, wilsonConfidenceInterval } from '../utils/math';

export type DashboardStrategyId =
  | 'OVER_UNDER'
  | 'EVEN_ODD'
  | 'RISE_FALL'
  | 'MATCHES'
  | 'DIFFERS'
  | 'HIGH_LOW'
  | 'TOUCH_NO_TOUCH'
  | 'ASIAN_BARRIER';

export type SignalEdgeTier =
  | 'STRONG_EDGE'
  | 'MODERATE_EDGE'
  | 'LOW_EDGE'
  | 'NO_TRADE';

export interface AutoPatternSummaryItem {
  id: 'EVEN_ODD' | 'OVER_UNDER' | 'RISE_FALL' | 'MATCHES';
  label: string;
  predictionLabel: string;
  probability: number; // 0..1
  sampleSize: number;
  hasEdge: boolean;
}

export interface StrategySignalResult {
  strategy: DashboardStrategyId;
  strategyLabel: string;
  headline: string; // e.g., "MATCH 8", "ODD", "OVER 4", or "NO TRADE" when stale/insufficient
  advisoryLean: string; // Always shows highest statistical lean for research transparency
  edgeTier: SignalEdgeTier;
  statusLabel: string;
  isActionableSignal: boolean;
  confidencePct: number; // 0..100 calibrated strength / probability display
  confidenceScore: number; // 0..100 statistical confidence from recent digit freq stdDev & low-entropy weight
  frequencyStdDev: number;
  entropyWeight: number;
  estimatedProbability: number; // 0..1
  baselineProbability: number; // 0..1
  confidenceInterval: [number, number];
  pValue: number;
  sampleSize: number;
  targetDigit: Digit | null;
  rationale: string;
  filterNote: string;
  generatedAt: number;
}

function smoothedBinaryStats(
  successes: number,
  trials: number,
  priorMean: number,
  priorStrength = 40,
): {
  posterior: number;
  ci: [number, number];
  zScore: number;
  pValue: number;
} {
  if (trials <= 0) {
    return {
      posterior: priorMean,
      ci: [0, 1],
      zScore: 0,
      pValue: 1,
    };
  }
  const posterior = clamp(
    (successes + priorStrength * priorMean) / (trials + priorStrength),
    0.001,
    0.999,
  );
  const ci = wilsonConfidenceInterval(successes, trials);
  const se = Math.sqrt((priorMean * (1 - priorMean)) / trials);
  const zScore = se > 0 ? (successes / trials - priorMean) / se : 0;
  const pValue = normalTwoTailedPValue(zScore);
  return { posterior, ci, zScore, pValue };
}

function classifyBinaryEdge(
  insufficient: boolean,
  pValue: number,
  posterior: number,
  baseline: number,
  entropyWeight: number,
  minDeltaForModerate = 0.012,
): { edgeTier: SignalEdgeTier; isActionable: boolean; statusLabel: string } {
  if (insufficient) {
    return {
      edgeTier: 'NO_TRADE',
      isActionable: false,
      statusLabel: 'Awaiting Fresh Minimum Sample',
    };
  }
  if (pValue < 0.05 && posterior > baseline) {
    return {
      edgeTier: 'STRONG_EDGE',
      isActionable: true,
      statusLabel: 'Recommended Signal · Statistically Significant',
    };
  }
  if (
    posterior - baseline >= minDeltaForModerate &&
    pValue < 0.35 &&
    entropyWeight >= 0.25
  ) {
    return {
      edgeTier: 'MODERATE_EDGE',
      isActionable: true,
      statusLabel: 'Recommended Signal · Empirical Skew Detected',
    };
  }
  return {
    edgeTier: 'LOW_EDGE',
    isActionable: false,
    statusLabel: 'Best Ranked Candidate · Low Edge (Near Uniform)',
  };
}

export function computeAutoPatternSummary(
  ticks: TickRecord[],
  frequency: FrequencyAnalysisResult,
  patterns: PatternAnalysisResult,
  prediction: PredictionEngineOutput,
): AutoPatternSummaryItem[] {
  const n = patterns.sampleSize;

  // 1. Even / Odd
  const oddS = smoothedBinaryStats(patterns.oddCount, n, 0.5);
  const evenS = smoothedBinaryStats(patterns.evenCount, n, 0.5);
  const pickOdd = oddS.posterior >= evenS.posterior;
  const parityProb = pickOdd ? oddS.posterior : evenS.posterior;

  // 2. Over / Under (barrier 4.5 => High 5-9 vs Low 0-4)
  const overS = smoothedBinaryStats(patterns.highCount, n, 0.5);
  const underS = smoothedBinaryStats(patterns.lowCount, n, 0.5);
  const pickOver = overS.posterior >= underS.posterior;
  const overUnderProb = pickOver ? overS.posterior : underS.posterior;

  // 3. Rise / Fall from spot quotes
  let riseCount = 0;
  let fallCount = 0;
  const quoteSlice = ticks.slice(-Math.max(25, Math.min(ticks.length, 200)));
  for (let i = 1; i < quoteSlice.length; i++) {
    const prev = quoteSlice[i - 1].numericQuote;
    const curr = quoteSlice[i].numericQuote;
    if (curr > prev) riseCount++;
    else if (curr < prev) fallCount++;
  }
  const rfTrials = riseCount + fallCount;
  const riseS = smoothedBinaryStats(riseCount, rfTrials, 0.5);
  const fallS = smoothedBinaryStats(fallCount, rfTrials, 0.5);
  const pickRise = riseS.posterior >= fallS.posterior;
  const rfProb = pickRise ? riseS.posterior : fallS.posterior;

  // 4. Top Matches candidate
  const topMatch = prediction.topCandidate;
  const matchDigit =
    topMatch?.digit ?? frequency.mostFrequent[0]?.digit ?? (0 as Digit);
  const matchProb = topMatch?.ensembleProbability ?? 0.1;

  return [
    {
      id: 'EVEN_ODD',
      label: 'EVEN/ODD',
      predictionLabel: n > 0 ? (pickOdd ? 'ODD' : 'EVEN') : '—',
      probability: parityProb,
      sampleSize: n,
      hasEdge: n >= 25 && (oddS.pValue < 0.05 || parityProb >= 0.515),
    },
    {
      id: 'OVER_UNDER',
      label: 'OVER/UNDER',
      predictionLabel: n > 0 ? (pickOver ? 'OVER' : 'UNDER') : '—',
      probability: overUnderProb,
      sampleSize: n,
      hasEdge: n >= 25 && (overS.pValue < 0.05 || overUnderProb >= 0.515),
    },
    {
      id: 'RISE_FALL',
      label: 'RISE/FALL',
      predictionLabel: rfTrials > 0 ? (pickRise ? 'RISE' : 'FALL') : '—',
      probability: rfProb,
      sampleSize: rfTrials,
      hasEdge: rfTrials >= 25 && (riseS.pValue < 0.05 || rfProb >= 0.515),
    },
    {
      id: 'MATCHES',
      label: 'MATCHES',
      predictionLabel: n > 0 ? `${matchDigit}` : '—',
      probability: matchProb,
      sampleSize: prediction.sampleSize,
      hasEdge:
        prediction.recommendation === 'SIGNAL' ||
        (prediction.sampleSize >= 25 &&
          Boolean(topMatch && topMatch.edgeOverUniform >= 0.005)),
    },
  ];
}

export interface StrategyEvaluationInput {
  strategy: DashboardStrategyId;
  targetDigit: Digit | 'AUTO_BEST';
  ticks: TickRecord[];
  digits: Digit[];
  frequency: FrequencyAnalysisResult;
  patterns: PatternAnalysisResult;
  signal: AnalyticalSignal;
  prediction: PredictionEngineOutput;
  minSampleSize: number;
  isStale: boolean;
}

export function evaluateDashboardStrategy(
  input: StrategyEvaluationInput,
): StrategySignalResult {
  const {
    strategy,
    targetDigit,
    ticks,
    digits,
    frequency,
    patterns,
    signal,
    prediction,
    minSampleSize,
    isStale,
  } = input;

  const now = Date.now();
  const n = digits.length;
  const resolvedDigit: Digit =
    targetDigit === 'AUTO_BEST'
      ? prediction.topCandidate?.digit ?? frequency.mostFrequent[0]?.digit ?? 0
      : targetDigit;

  const insufficient = isStale || n < minSampleSize;

  switch (strategy) {
    case 'MATCHES': {
      const candidate =
        targetDigit === 'AUTO_BEST'
          ? prediction.topCandidate
          : prediction.candidates.find((c) => c.digit === targetDigit) ??
            prediction.topCandidate;

      const prob = candidate?.ensembleProbability ?? 0.1;
      const ci = candidate?.confidenceInterval ?? ([0, 1] as [number, number]);
      const chosen = candidate?.digit ?? resolvedDigit;
      const matchInsufficient =
        isStale || prediction.sampleSize < minSampleSize || !candidate;

      const strictSignal =
        !matchInsufficient &&
        prediction.recommendation === 'SIGNAL' &&
        (targetDigit === 'AUTO_BEST' ||
          (candidate.expectedValuePoint > 0 && candidate.modelAgreement >= 0.45));

      const moderateEdge =
        !matchInsufficient &&
        !strictSignal &&
        candidate.edgeOverUniform >= 0.004 &&
        candidate.modelAgreement >= 0.4;

      const edgeTier: SignalEdgeTier = matchInsufficient
        ? 'NO_TRADE'
        : strictSignal
          ? 'STRONG_EDGE'
          : moderateEdge
            ? 'MODERATE_EDGE'
            : 'LOW_EDGE';

      const isActionableSignal = edgeTier === 'STRONG_EDGE' || edgeTier === 'MODERATE_EDGE';

      const statusLabel =
        edgeTier === 'NO_TRADE'
          ? isStale
            ? 'Feed Stale — Signal Paused'
            : `Collecting Minimum Sample (${prediction.sampleSize}/${minSampleSize}t)`
          : edgeTier === 'STRONG_EDGE'
            ? 'Recommended Signal · Positive EV Passed'
            : edgeTier === 'MODERATE_EDGE'
              ? 'Recommended Signal · Positive Uniform Skew'
              : 'Best Ranked Candidate · Low Edge (Near Uniform)';

      const confidencePct = candidate
        ? clamp(
            0.55 * prediction.confidenceScore +
              0.45 *
                (candidate.modelAgreement * 55 +
                  clamp((prob - 0.095) / 0.08, 0, 1) * 45),
            6,
            98,
          )
        : 0;

      const filterNote =
        edgeTier === 'NO_TRADE'
          ? prediction.gateReasons[0] ??
            `Need at least ${minSampleSize} fresh ticks (${prediction.sampleSize} loaded).`
          : edgeTier === 'STRONG_EDGE'
            ? `Passed statistical & EV gates (Point EV ${(candidate!.expectedValuePoint * 100).toFixed(2)}% · Confidence ${prediction.confidenceScore.toFixed(1)}/100).`
            : edgeTier === 'MODERATE_EDGE'
              ? `Digit ${chosen} leads ensemble by +${(candidate!.edgeOverUniform * 100).toFixed(2)}% with ${(prediction.entropyWeight * 100).toFixed(0)}% entropy weight.`
              : `High entropy / near-uniform dispersion (Confidence ${prediction.confidenceScore.toFixed(1)}/100, σ=${(prediction.recentFrequencyStdDev * 100).toFixed(2)}%); weighted down to avoid low-edge signals.`;

      return {
        strategy,
        strategyLabel: 'Matches',
        headline: matchInsufficient ? 'NO TRADE' : `MATCH ${chosen}`,
        advisoryLean: `MATCH ${chosen} (${(prob * 100).toFixed(1)}%)`,
        edgeTier,
        statusLabel,
        isActionableSignal,
        confidencePct,
        confidenceScore: prediction.confidenceScore,
        frequencyStdDev: prediction.recentFrequencyStdDev,
        entropyWeight: prediction.entropyWeight,
        estimatedProbability: prob,
        baselineProbability: 0.1,
        confidenceInterval: ci,
        pValue: prediction.chiSquarePValue,
        sampleSize: prediction.sampleSize,
        targetDigit: chosen,
        rationale: candidate
          ? `Ensemble ${(prob * 100).toFixed(2)}% vs 10.00% baseline · Confidence ${prediction.confidenceScore.toFixed(1)}/100 (σ=${(prediction.recentFrequencyStdDev * 100).toFixed(2)}%)`
          : 'Waiting for sufficient tick history.',
        filterNote,
        generatedAt: now,
      };
    }

    case 'DIFFERS': {
      const candidate =
        targetDigit === 'AUTO_BEST'
          ? signal.candidates[0]
          : signal.candidates.find((c) => c.digit === targetDigit) ??
            signal.candidates[0];
      const chosen = candidate?.digit ?? resolvedDigit;
      const digitCount = frequency.digits[chosen]?.count ?? 0;
      const smoothedMatchFreq = (digitCount + 12) / (n + 120);
      const differsProb =
        signal.mode === 'DIFFERS' && candidate
          ? candidate.estimatedProbability
          : 1 - smoothedMatchFreq;
      const ci =
        signal.mode === 'DIFFERS' && candidate
          ? candidate.confidenceInterval
          : wilsonConfidenceInterval(
              Math.max(0, n - digitCount),
              Math.max(1, n),
            );

      const score = candidate?.analyticalScore ?? 0;
      const digitZ = frequency.digits[chosen]?.zScore ?? 0;
      const empDiffersP =
        n > 0 ? Math.min(1, Math.max(0.0001, Math.exp(-0.5 * digitZ * digitZ))) : 1;

      const strictSig = !insufficient && signal.mode === 'DIFFERS' && signal.hasSignal;
      const moderateSig =
        !insufficient &&
        !strictSig &&
        differsProb >= 0.903 &&
        prediction.entropyWeight >= 0.25;
      const edgeTier: SignalEdgeTier = insufficient
        ? 'NO_TRADE'
        : strictSig
          ? 'STRONG_EDGE'
          : moderateSig
            ? 'MODERATE_EDGE'
            : 'LOW_EDGE';
      const isSig = edgeTier === 'STRONG_EDGE' || edgeTier === 'MODERATE_EDGE';

      return {
        strategy,
        strategyLabel: 'Differs',
        headline: insufficient ? 'NO TRADE' : `DIFFERS ${chosen}`,
        advisoryLean: `DIFFERS ${chosen} (${(differsProb * 100).toFixed(1)}%)`,
        edgeTier,
        statusLabel: insufficient
          ? isStale
            ? 'Feed Stale — Signal Paused'
            : `Collecting Minimum Sample (${n}/${minSampleSize}t)`
          : edgeTier === 'STRONG_EDGE'
            ? 'Recommended Signal · Evidence Threshold Passed'
            : edgeTier === 'MODERATE_EDGE'
              ? 'Recommended Signal · Positive Avoidance Skew'
              : 'Best Ranked Candidate · Low Edge (Near Uniform)',
        isActionableSignal: isSig,
        confidencePct: clamp(
          0.5 * prediction.confidenceScore +
            0.5 * Math.max(score, differsProb * 100 - 15),
          8,
          98,
        ),
        confidenceScore: prediction.confidenceScore,
        frequencyStdDev: prediction.recentFrequencyStdDev,
        entropyWeight: prediction.entropyWeight,
        estimatedProbability: differsProb,
        baselineProbability: 0.9,
        confidenceInterval: ci,
        pValue: empDiffersP,
        sampleSize: n,
        targetDigit: chosen,
        rationale: `Avoidance probability ${(differsProb * 100).toFixed(2)}% vs 90.00% uniform baseline (score ${score.toFixed(1)}/100).`,
        filterNote: insufficient
          ? signal.noSignalReason ?? `Need at least ${minSampleSize} fresh ticks (${n} loaded).`
          : edgeTier === 'STRONG_EDGE'
            ? 'Evidence score passed configured significance threshold.'
            : edgeTier === 'MODERATE_EDGE'
              ? `Digit ${chosen} under-represented vs 10% uniform rate; avoidance probability elevated.`
              : 'Avoidance edge is close to 90.0% theoretical baseline; normal random variation applies.',
        generatedAt: now,
      };
    }

    case 'EVEN_ODD': {
      const oddStats = smoothedBinaryStats(patterns.oddCount, n, 0.5);
      const evenStats = smoothedBinaryStats(patterns.evenCount, n, 0.5);
      const pickOdd = oddStats.posterior >= evenStats.posterior;
      const active = pickOdd ? oddStats : evenStats;
      const edge = classifyBinaryEdge(
        insufficient,
        active.pValue,
        active.posterior,
        0.5,
        prediction.entropyWeight,
      );
      const streak = patterns.currentOddEvenStreak;
      const label = pickOdd ? 'ODD' : 'EVEN';

      return {
        strategy,
        strategyLabel: 'Even/Odd',
        headline: insufficient ? 'NO TRADE' : label,
        advisoryLean: `${label} (${(active.posterior * 100).toFixed(1)}%)`,
        edgeTier: edge.edgeTier,
        statusLabel: edge.statusLabel,
        isActionableSignal: edge.isActionable,
        confidencePct: clamp(
          0.4 * prediction.confidenceScore + 0.6 * (active.posterior * 100),
          10,
          95,
        ),
        confidenceScore: prediction.confidenceScore,
        frequencyStdDev: prediction.recentFrequencyStdDev,
        entropyWeight: prediction.entropyWeight,
        estimatedProbability: active.posterior,
        baselineProbability: 0.5,
        confidenceInterval: active.ci,
        pValue: active.pValue,
        sampleSize: n,
        targetDigit: null,
        rationale: `Odd ${patterns.oddCount} vs Even ${patterns.evenCount} (${n} ticks) · Current streak: ${streak.parity ?? '—'} x${streak.length}`,
        filterNote: insufficient
          ? `Need at least ${minSampleSize} fresh ticks (${n} loaded).`
          : edge.edgeTier === 'STRONG_EDGE'
            ? `Parity imbalance significant (p=${active.pValue.toFixed(4)} < 0.05).`
            : edge.edgeTier === 'MODERATE_EDGE'
              ? `${label} leads empirical parity at ${(active.posterior * 100).toFixed(1)}% (p=${active.pValue.toFixed(3)}).`
              : `Parity p=${active.pValue.toFixed(3)} is near 50/50 baseline; treat as low-edge research lean.`,
        generatedAt: now,
      };
    }

    case 'OVER_UNDER': {
      const barrier = targetDigit === 'AUTO_BEST' ? 4 : targetDigit;
      let overCount = 0;
      let underCount = 0;
      for (const d of digits) {
        if (targetDigit === 'AUTO_BEST') {
          if (d >= 5) overCount++;
          else underCount++;
        } else {
          if (d > barrier) overCount++;
          else if (d < barrier) underCount++;
        }
      }
      const overBase = targetDigit === 'AUTO_BEST' ? 0.5 : (9 - barrier) / 10;
      const underBase = targetDigit === 'AUTO_BEST' ? 0.5 : barrier / 10;

      const overS = smoothedBinaryStats(overCount, n, Math.max(0.05, overBase));
      const underS = smoothedBinaryStats(underCount, n, Math.max(0.05, underBase));
      const overEdge = overS.posterior - overBase;
      const underEdge = underS.posterior - underBase;
      const pickOver = overEdge >= underEdge;
      const active = pickOver ? overS : underS;
      const activeBase = pickOver ? overBase : underBase;
      const edge = classifyBinaryEdge(
        insufficient,
        active.pValue,
        active.posterior,
        activeBase,
        prediction.entropyWeight,
      );
      const label =
        targetDigit === 'AUTO_BEST'
          ? pickOver
            ? 'OVER 4'
            : 'UNDER 5'
          : pickOver
            ? `OVER ${barrier}`
            : `UNDER ${barrier}`;

      return {
        strategy,
        strategyLabel: 'Over/Under',
        headline: insufficient ? 'NO TRADE' : label,
        advisoryLean: `${label} (${(active.posterior * 100).toFixed(1)}%)`,
        edgeTier: edge.edgeTier,
        statusLabel: edge.statusLabel,
        isActionableSignal: edge.isActionable,
        confidencePct: clamp(
          0.4 * prediction.confidenceScore + 0.6 * (active.posterior * 100),
          10,
          95,
        ),
        confidenceScore: prediction.confidenceScore,
        frequencyStdDev: prediction.recentFrequencyStdDev,
        entropyWeight: prediction.entropyWeight,
        estimatedProbability: active.posterior,
        baselineProbability: activeBase,
        confidenceInterval: active.ci,
        pValue: active.pValue,
        sampleSize: n,
        targetDigit: targetDigit === 'AUTO_BEST' ? null : barrier,
        rationale: `${label}: posterior ${(active.posterior * 100).toFixed(2)}% vs ${(activeBase * 100).toFixed(1)}% theoretical baseline (z=${active.zScore.toFixed(2)}).`,
        filterNote: insufficient
          ? `Need at least ${minSampleSize} fresh ticks (${n} loaded).`
          : edge.edgeTier === 'STRONG_EDGE'
            ? `Boundary skew significant at p=${active.pValue.toFixed(4)}.`
            : edge.edgeTier === 'MODERATE_EDGE'
              ? `${label} shows positive empirical skew over ${(activeBase * 100).toFixed(1)}% baseline (p=${active.pValue.toFixed(3)}).`
              : `Over/Under distribution is near uniform baseline (p=${active.pValue.toFixed(3)}).`,
        generatedAt: now,
      };
    }

    case 'RISE_FALL': {
      let riseCount = 0;
      let fallCount = 0;
      const slice = ticks.slice(-Math.max(25, Math.min(ticks.length, 500)));
      for (let i = 1; i < slice.length; i++) {
        if (slice[i].numericQuote > slice[i - 1].numericQuote) riseCount++;
        else if (slice[i].numericQuote < slice[i - 1].numericQuote) fallCount++;
      }
      const trials = riseCount + fallCount;
      const riseS = smoothedBinaryStats(riseCount, trials, 0.5);
      const fallS = smoothedBinaryStats(fallCount, trials, 0.5);
      const pickRise = riseS.posterior >= fallS.posterior;
      const active = pickRise ? riseS : fallS;
      const rfInsufficient = isStale || trials < minSampleSize;
      const edge = classifyBinaryEdge(
        rfInsufficient,
        active.pValue,
        active.posterior,
        0.5,
        prediction.entropyWeight,
      );
      const label = pickRise ? 'RISE' : 'FALL';

      return {
        strategy,
        strategyLabel: 'Rise/Fall',
        headline: rfInsufficient ? 'NO TRADE' : label,
        advisoryLean: `${label} (${(active.posterior * 100).toFixed(1)}%)`,
        edgeTier: edge.edgeTier,
        statusLabel: edge.statusLabel,
        isActionableSignal: edge.isActionable,
        confidencePct: clamp(
          0.4 * prediction.confidenceScore + 0.6 * (active.posterior * 100),
          10,
          95,
        ),
        confidenceScore: prediction.confidenceScore,
        frequencyStdDev: prediction.recentFrequencyStdDev,
        entropyWeight: prediction.entropyWeight,
        estimatedProbability: active.posterior,
        baselineProbability: 0.5,
        confidenceInterval: active.ci,
        pValue: active.pValue,
        sampleSize: trials,
        targetDigit: null,
        rationale: `Spot moves: ${riseCount} Rise / ${fallCount} Fall (${trials} non-flat transitions).`,
        filterNote: rfInsufficient
          ? `Need ${minSampleSize} fresh directional transitions (${trials} available).`
          : edge.edgeTier === 'STRONG_EDGE'
            ? `Directional drift significant (p=${active.pValue.toFixed(4)} < 0.05).`
            : edge.edgeTier === 'MODERATE_EDGE'
              ? `${label} drift exceeds 50% baseline at ${(active.posterior * 100).toFixed(1)}% (p=${active.pValue.toFixed(3)}).`
              : `Tick-to-tick spot moves match 50/50 random walk (p=${active.pValue.toFixed(3)}).`,
        generatedAt: now,
      };
    }

    case 'HIGH_LOW': {
      const highS = smoothedBinaryStats(patterns.highCount, n, 0.5);
      const lowS = smoothedBinaryStats(patterns.lowCount, n, 0.5);
      const pickHigh = highS.posterior >= lowS.posterior;
      const active = pickHigh ? highS : lowS;
      const edge = classifyBinaryEdge(
        insufficient,
        active.pValue,
        active.posterior,
        0.5,
        prediction.entropyWeight,
      );
      const streak = patterns.currentHighLowStreak;
      const label = pickHigh ? 'HIGH (5-9)' : 'LOW (0-4)';

      return {
        strategy,
        strategyLabel: 'High/Low',
        headline: insufficient ? 'NO TRADE' : label,
        advisoryLean: `${pickHigh ? 'HIGH 5-9' : 'LOW 0-4'} (${(active.posterior * 100).toFixed(1)}%)`,
        edgeTier: edge.edgeTier,
        statusLabel: edge.statusLabel,
        isActionableSignal: edge.isActionable,
        confidencePct: clamp(
          0.4 * prediction.confidenceScore + 0.6 * (active.posterior * 100),
          10,
          95,
        ),
        confidenceScore: prediction.confidenceScore,
        frequencyStdDev: prediction.recentFrequencyStdDev,
        entropyWeight: prediction.entropyWeight,
        estimatedProbability: active.posterior,
        baselineProbability: 0.5,
        confidenceInterval: active.ci,
        pValue: active.pValue,
        sampleSize: n,
        targetDigit: null,
        rationale: `High (5-9): ${patterns.highCount} vs Low (0-4): ${patterns.lowCount} · Streak: ${streak.band ?? '—'} x${streak.length}`,
        filterNote: insufficient
          ? `Need at least ${minSampleSize} fresh ticks (${n} loaded).`
          : edge.edgeTier === 'STRONG_EDGE'
            ? `High/Low digit band skew significant (p=${active.pValue.toFixed(4)}).`
            : edge.edgeTier === 'MODERATE_EDGE'
              ? `${label} band leads empirical split at ${(active.posterior * 100).toFixed(1)}% (p=${active.pValue.toFixed(3)}).`
              : `Band balance within random expectation (p=${active.pValue.toFixed(3)}).`,
        generatedAt: now,
      };
    }

    case 'TOUCH_NO_TOUCH': {
      const horizon = 5;
      let touchHits = 0;
      const windows = Math.max(0, n - horizon);
      for (let i = 0; i < windows; i++) {
        let hit = false;
        for (let k = 1; k <= horizon; k++) {
          if (digits[i + k] === resolvedDigit) {
            hit = true;
            break;
          }
        }
        if (hit) touchHits++;
      }
      const touchBase = 1 - Math.pow(0.9, horizon); // ~0.40951
      const noTouchBase = 1 - touchBase; // ~0.59049
      const touchS = smoothedBinaryStats(touchHits, windows, touchBase, 30);
      const noTouchS = smoothedBinaryStats(
        windows - touchHits,
        windows,
        noTouchBase,
        30,
      );
      const touchEdge = touchS.posterior - touchBase;
      const noTouchEdge = noTouchS.posterior - noTouchBase;
      const pickTouch = touchEdge >= noTouchEdge;
      const active = pickTouch ? touchS : noTouchS;
      const activeBase = pickTouch ? touchBase : noTouchBase;
      const tntInsufficient = insufficient || windows < 25;
      const edge = classifyBinaryEdge(
        tntInsufficient,
        active.pValue,
        active.posterior,
        activeBase,
        prediction.entropyWeight,
      );
      const label = `${pickTouch ? 'TOUCH' : 'NO TOUCH'} D${resolvedDigit}`;

      return {
        strategy,
        strategyLabel: 'Touch/No Touch',
        headline: tntInsufficient ? 'NO TRADE' : label,
        advisoryLean: `${label} (${(active.posterior * 100).toFixed(1)}%)`,
        edgeTier: edge.edgeTier,
        statusLabel: edge.statusLabel,
        isActionableSignal: edge.isActionable,
        confidencePct: clamp(
          0.4 * prediction.confidenceScore + 0.6 * (active.posterior * 100),
          10,
          95,
        ),
        confidenceScore: prediction.confidenceScore,
        frequencyStdDev: prediction.recentFrequencyStdDev,
        entropyWeight: prediction.entropyWeight,
        estimatedProbability: active.posterior,
        baselineProbability: activeBase,
        confidenceInterval: active.ci,
        pValue: active.pValue,
        sampleSize: windows,
        targetDigit: resolvedDigit,
        rationale: `5-tick horizon for Digit ${resolvedDigit}: ${touchHits}/${windows} touch windows vs ${(touchBase * 100).toFixed(1)}% random baseline.`,
        filterNote: tntInsufficient
          ? `Need at least ${Math.max(minSampleSize, 30)} fresh ticks (${n} loaded).`
          : edge.edgeTier === 'STRONG_EDGE'
            ? `5-tick touch rate departs from theoretical (p=${active.pValue.toFixed(4)}).`
            : edge.edgeTier === 'MODERATE_EDGE'
              ? `${label} shows empirical horizon skew (p=${active.pValue.toFixed(3)}).`
              : `5-tick touch frequency aligns with binomial expectation (p=${active.pValue.toFixed(3)}).`,
        generatedAt: now,
      };
    }

    case 'ASIAN_BARRIER': {
      const slice = ticks.slice(-Math.max(25, Math.min(ticks.length, 500)));
      let aboveCount = 0;
      let belowCount = 0;
      for (let i = 4; i < slice.length; i++) {
        const avg =
          (slice[i - 4].numericQuote +
            slice[i - 3].numericQuote +
            slice[i - 2].numericQuote +
            slice[i - 1].numericQuote +
            slice[i].numericQuote) /
          5;
        if (slice[i].numericQuote > avg) aboveCount++;
        else if (slice[i].numericQuote < avg) belowCount++;
      }
      const trials = aboveCount + belowCount;
      const upS = smoothedBinaryStats(aboveCount, trials, 0.5);
      const downS = smoothedBinaryStats(belowCount, trials, 0.5);
      const pickUp = upS.posterior >= downS.posterior;
      const active = pickUp ? upS : downS;
      const asianInsufficient = isStale || trials < minSampleSize;
      const edge = classifyBinaryEdge(
        asianInsufficient,
        active.pValue,
        active.posterior,
        0.5,
        prediction.entropyWeight,
      );
      const label = pickUp ? 'ASIAN UP' : 'ASIAN DOWN';

      return {
        strategy,
        strategyLabel: 'Asian/Barrier',
        headline: asianInsufficient ? 'NO TRADE' : label,
        advisoryLean: `${label} (${(active.posterior * 100).toFixed(1)}%)`,
        edgeTier: edge.edgeTier,
        statusLabel: edge.statusLabel,
        isActionableSignal: edge.isActionable,
        confidencePct: clamp(
          0.4 * prediction.confidenceScore + 0.6 * (active.posterior * 100),
          10,
          95,
        ),
        confidenceScore: prediction.confidenceScore,
        frequencyStdDev: prediction.recentFrequencyStdDev,
        entropyWeight: prediction.entropyWeight,
        estimatedProbability: active.posterior,
        baselineProbability: 0.5,
        confidenceInterval: active.ci,
        pValue: active.pValue,
        sampleSize: trials,
        targetDigit: null,
        rationale: `5-tick Asian mean comparisons: ${aboveCount} above average vs ${belowCount} below average.`,
        filterNote: asianInsufficient
          ? `Need ${minSampleSize} fresh Asian barrier trials (${trials} available).`
          : edge.edgeTier === 'STRONG_EDGE'
            ? `Spot vs 5-tick Asian mean shows directional drift (p=${active.pValue.toFixed(4)}).`
            : edge.edgeTier === 'MODERATE_EDGE'
              ? `${label} shows empirical skew above 50% baseline (p=${active.pValue.toFixed(3)}).`
              : `Spot vs 5-tick Asian mean is consistent with symmetric drift (p=${active.pValue.toFixed(3)}).`,
        generatedAt: now,
      };
    }
  }
}
