import type { FeedMode, TickRecord } from '../types/market';
import type {
  BacktestConfig,
  BacktestObservation,
  BacktestReport,
  Digit,
  SignalThresholds,
  SignalWeights,
} from '../types/quant';
import { clamp, wilsonConfidenceInterval } from '../utils/math';
import { runMatchesPredictionEngine } from './predictionEngine';
import { generateAnalyticalSignal } from './signalEngine';

/**
 * Strictly causal walk-forward backtester.
 * Zero look-ahead bias: to evaluate tick at index i, the engine ONLY receives
 * ticks[Math.max(0, i - windowSize) ... i - 1]. Tick i is strictly out-of-sample
 * relative to the lookback window.
 */
export function runCausalBacktest(
  ticks: TickRecord[],
  config: BacktestConfig,
  weights: SignalWeights,
  thresholds: SignalThresholds,
  source: FeedMode,
): BacktestReport {
  const validTicks = ticks.filter((t) => t.lastDigit !== null) as Array<
    TickRecord & { lastDigit: Digit }
  >;

  const strategy = config.strategy ?? 'EVIDENCE_SCORE';
  const payout = config.payoutMultiplier ?? 8.9;
  const totalTicksLoaded = validTicks.length;
  const startIndex = Math.max(config.minSampleSize, config.windowSize);
  const splitIndex = Math.floor(
    startIndex + (totalTicksLoaded - startIndex) * clamp(config.trainRatio, 0.2, 0.9),
  );

  const observations: BacktestObservation[] = [];
  let noSignalSteps = 0;
  let totalEvaluated = 0;

  const step = Math.max(1, config.stepSize);
  const effectiveThresholds: SignalThresholds = {
    ...thresholds,
    minSampleSize: config.minSampleSize,
    minEvidenceScore: config.minScoreThreshold,
  };

  for (let i = startIndex; i < totalTicksLoaded; i += step) {
    totalEvaluated++;
    const lookbackStart = Math.max(0, i - config.windowSize);
    const causalDigits: Digit[] = [];
    for (let j = lookbackStart; j < i; j++) {
      causalDigits.push(validTicks[j].lastDigit);
    }

    const actualDigit = validTicks[i].lastDigit;
    const isOutOfSample = i >= splitIndex;

    if (strategy === 'ENSEMBLE_EV') {
      const pred = runMatchesPredictionEngine({
        symbol: config.symbol,
        digits: causalDigits,
        latestEpoch: validTicks[i - 1].epoch,
        payoutMultiplier: payout,
        minSampleSize: config.minSampleSize,
        dataQualityRatio: 1,
        isStale: false,
        requirePositiveLowerBoundEv: false, // evaluate filtered EV signals where point EV > 0
        minExpectedValueEdge: 0,
      });

      if (pred.recommendation !== 'SIGNAL' || pred.recommendedDigit === null || !pred.topCandidate) {
        noSignalSteps++;
        continue;
      }

      const hit = actualDigit === pred.recommendedDigit;
      const pnlUnits = hit ? payout - 1 : -1;

      observations.push({
        index: i,
        epoch: validTicks[i].epoch,
        actualDigit,
        predictedMode: 'MATCHES',
        targetDigit: pred.recommendedDigit,
        analyticalScore: Number((pred.topCandidate.modelAgreement * 100).toFixed(1)),
        estimatedProbability: pred.topCandidate.ensembleProbability,
        expectedValue: pred.topCandidate.expectedValuePoint,
        pnlUnits,
        hit,
        isOutOfSample,
      });
    } else {
      const signal = generateAnalyticalSignal({
        symbol: config.symbol,
        digits: causalDigits,
        windowSize: config.windowSize,
        mode: config.mode,
        targetDigit: config.targetDigit,
        weights,
        thresholds: effectiveThresholds,
        dataQualityRatio: 1,
        isStale: false,
        source,
      });

      if (!signal.hasSignal || signal.targetDigit === null || signal.estimatedProbability === null) {
        noSignalSteps++;
        continue;
      }

      const hit =
        config.mode === 'MATCHES'
          ? actualDigit === signal.targetDigit
          : actualDigit !== signal.targetDigit;

      const effectivePayout = config.mode === 'MATCHES' ? payout : 1.09;
      const pnlUnits = hit ? effectivePayout - 1 : -1;

      observations.push({
        index: i,
        epoch: validTicks[i].epoch,
        actualDigit,
        predictedMode: config.mode,
        targetDigit: signal.targetDigit,
        analyticalScore: signal.analyticalScore,
        estimatedProbability: signal.estimatedProbability,
        pnlUnits,
        hit,
        isOutOfSample,
      });
    }
  }

  const totalSignals = observations.length;
  const hits = observations.filter((o) => o.hit).length;
  const overallHitRate = totalSignals > 0 ? hits / totalSignals : null;

  const matchesObs = observations.filter((o) => o.predictedMode === 'MATCHES');
  const differsObs = observations.filter((o) => o.predictedMode === 'DIFFERS');
  const matchesHitRate =
    matchesObs.length > 0
      ? matchesObs.filter((o) => o.hit).length / matchesObs.length
      : null;
  const differsHitRate =
    differsObs.length > 0
      ? differsObs.filter((o) => o.hit).length / differsObs.length
      : null;

  let brierSum = 0;
  let logLossSum = 0;
  let maxConsecutiveMisses = 0;
  let curMisses = 0;
  let runningEq = 0;
  let peakEq = 0;
  let maxDrawdownUnits = 0;
  let oosRunningEq = 0;
  let oosPeakEq = 0;
  let outOfSampleMaxDrawdownUnits = 0;

  for (const obs of observations) {
    const y = obs.hit ? 1 : 0;
    const p = clamp(obs.estimatedProbability, 1e-6, 1 - 1e-6);
    brierSum += (p - y) * (p - y);
    logLossSum += -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
    if (obs.hit) {
      curMisses = 0;
    } else {
      curMisses++;
      if (curMisses > maxConsecutiveMisses) maxConsecutiveMisses = curMisses;
    }

    const pnl = obs.pnlUnits ?? 0;
    runningEq += pnl;
    if (runningEq > peakEq) peakEq = runningEq;
    if (peakEq - runningEq > maxDrawdownUnits) {
      maxDrawdownUnits = peakEq - runningEq;
    }

    if (obs.isOutOfSample) {
      oosRunningEq += pnl;
      if (oosRunningEq > oosPeakEq) oosPeakEq = oosRunningEq;
      if (oosPeakEq - oosRunningEq > outOfSampleMaxDrawdownUnits) {
        outOfSampleMaxDrawdownUnits = oosPeakEq - oosRunningEq;
      }
    }
  }

  const inSampleObs = observations.filter((o) => !o.isOutOfSample);
  const outSampleObs = observations.filter((o) => o.isOutOfSample);

  const inSampleHitRate =
    inSampleObs.length > 0
      ? inSampleObs.filter((o) => o.hit).length / inSampleObs.length
      : null;
  const outOfSampleHitRate =
    outSampleObs.length > 0
      ? outSampleObs.filter((o) => o.hit).length / outSampleObs.length
      : null;

  const inSamplePnlUnits = Number(
    inSampleObs.reduce((acc, o) => acc + (o.pnlUnits ?? 0), 0).toFixed(3),
  );
  const outOfSamplePnlUnits = Number(
    outSampleObs.reduce((acc, o) => acc + (o.pnlUnits ?? 0), 0).toFixed(3),
  );

  const windowBreakdown: Array<{ segment: string; signals: number; hitRate: number }> = [];
  if (totalSignals >= 4) {
    const chunkSize = Math.ceil(totalSignals / 4);
    for (let q = 0; q < 4; q++) {
      const slice = observations.slice(q * chunkSize, (q + 1) * chunkSize);
      if (slice.length > 0) {
        const qHits = slice.filter((o) => o.hit).length;
        windowBreakdown.push({
          segment: `Q${q + 1} (${slice.length})`,
          signals: slice.length,
          hitRate: qHits / slice.length,
        });
      }
    }
  }

  const baselineHitRate =
    strategy === 'ENSEMBLE_EV' || config.mode === 'MATCHES' ? 0.1 : 0.9;

  return {
    config,
    source,
    totalTicksLoaded,
    totalObservationsEvaluated: totalEvaluated,
    totalAnalyticalSignals: totalSignals,
    noSignalSteps,
    matchesSignals: matchesObs.length,
    differsSignals: differsObs.length,
    matchesHitRate,
    differsHitRate,
    overallHitRate,
    baselineHitRate,
    hitRateConfidenceInterval:
      totalSignals > 0 ? wilsonConfidenceInterval(hits, totalSignals) : null,
    brierScore: totalSignals > 0 ? brierSum / totalSignals : null,
    logLoss: totalSignals > 0 ? logLossSum / totalSignals : null,
    maxConsecutiveMisses,
    maxDrawdownUnits: Number(maxDrawdownUnits.toFixed(3)),
    outOfSampleMaxDrawdownUnits: Number(outOfSampleMaxDrawdownUnits.toFixed(3)),
    inSampleHitRate,
    outOfSampleHitRate,
    outOfSampleSignals: outSampleObs.length,
    inSamplePnlUnits,
    outOfSamplePnlUnits,
    observations: observations.slice(-150),
    windowBreakdown,
    limitations: [
      'Out-of-sample evaluation splits chronological history cleanly at trainRatio; every signal uses strictly prior ticks [i - W, i - 1] with zero look-ahead bias.',
      'Statistical classification hit rate measures empirical digit accuracy, NOT guaranteed live trading profitability.',
      'In synthetic random indices, apparent in-sample edges commonly regress toward the 10% (Matches) / 90% (Differs) baseline out-of-sample.',
    ],
    generatedAt: Date.now(),
  };
}
