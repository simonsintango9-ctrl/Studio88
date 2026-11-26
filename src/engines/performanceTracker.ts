import type { TickRecord } from '../types/market';
import type {
  Digit,
  PredictionPerformanceMetrics,
  RecordedPrediction,
} from '../types/quant';
import { clamp } from '../utils/math';

/**
 * Settles any PENDING predictions for the matching symbol once a strictly newer tick arrives.
 */
export function settlePendingPredictions(
  predictions: RecordedPrediction[],
  latestTick: TickRecord,
): { updated: RecordedPrediction[]; newlySettledCount: number } {
  if (latestTick.lastDigit === null) {
    return { updated: predictions, newlySettledCount: 0 };
  }

  let newlySettledCount = 0;
  const actualDigit = latestTick.lastDigit as Digit;

  const updated = predictions.map((pred) => {
    if (pred.status !== 'PENDING') return pred;
    if (pred.symbol !== latestTick.symbol) return pred;
    // Settle on the first tick strictly newer than the tick that produced the prediction
    const isNewerTick =
      latestTick.epoch > pred.baseEpoch ||
      (latestTick.epoch === pred.baseEpoch && latestTick.id !== pred.baseTickId);
    if (!isNewerTick) return pred;

    const hit = actualDigit === pred.targetDigit;
    const pnlUnits =
      pred.recommendation === 'SIGNAL'
        ? hit
          ? pred.payoutMultiplier - 1
          : -1
        : 0;

    newlySettledCount++;
    return {
      ...pred,
      status: 'SETTLED' as const,
      actualDigit,
      settledEpoch: latestTick.epoch,
      settledAt: Date.now(),
      hit,
      pnlUnits,
    };
  });

  return { updated, newlySettledCount };
}

/**
 * Computes real-time calibration, Brier score, Log Loss, hit rates, and cumulative PnL
 * across recorded predictions.
 */
export function computePredictionPerformance(
  predictions: RecordedPrediction[],
): PredictionPerformanceMetrics {
  const totalRecorded = predictions.length;
  const settled = predictions.filter((p) => p.status === 'SETTLED');
  const pendingCount = totalRecorded - settled.length;

  const signals = settled.filter((p) => p.recommendation === 'SIGNAL');
  const noTrades = settled.filter((p) => p.recommendation === 'NO_TRADE');

  const signalHits = signals.filter((p) => p.hit).length;
  const noTradeHits = noTrades.filter((p) => p.hit).length;
  const totalHits = settled.filter((p) => p.hit).length;

  const signalHitRate = signals.length > 0 ? signalHits / signals.length : null;
  const noTradeCounterfactualHitRate =
    noTrades.length > 0 ? noTradeHits / noTrades.length : null;
  const overallHitRate = settled.length > 0 ? totalHits / settled.length : null;

  let cumulativeSignalPnl = 0;
  let signalEvSum = 0;
  for (const s of signals) {
    cumulativeSignalPnl += s.pnlUnits ?? 0;
    signalEvSum += s.expectedValue;
  }

  let probSum = 0;
  let brierSum = 0;
  let logLossSum = 0;

  let curWin = 0;
  let curLoss = 0;
  let maxWin = 0;
  let maxLoss = 0;
  let runningPnl = 0;
  let peakSignalPnl = 0;
  let maxDrawdownUnits = 0;

  // Iterate chronologically (oldest -> newest) for streaks and equity drawdown
  const chronoSettled = [...settled].sort((a, b) => a.recordedAt - b.recordedAt);
  for (const p of chronoSettled) {
    const y = p.hit ? 1 : 0;
    const prob = clamp(p.estimatedProbability, 1e-6, 1 - 1e-6);
    probSum += prob;
    brierSum += (prob - y) * (prob - y);
    logLossSum += -(y * Math.log(prob) + (1 - y) * Math.log(1 - prob));

    if (p.recommendation === 'SIGNAL') {
      runningPnl += p.pnlUnits ?? 0;
      if (runningPnl > peakSignalPnl) peakSignalPnl = runningPnl;
      const dd = peakSignalPnl - runningPnl;
      if (dd > maxDrawdownUnits) maxDrawdownUnits = dd;

      if (p.hit) {
        curWin++;
        curLoss = 0;
        if (curWin > maxWin) maxWin = curWin;
      } else {
        curLoss++;
        curWin = 0;
        if (curLoss > maxLoss) maxLoss = curLoss;
      }
    }
  }

  const currentDrawdownUnits = Math.max(0, peakSignalPnl - runningPnl);

  const meanPredictedProbability =
    settled.length > 0 ? probSum / settled.length : null;
  const calibrationGap =
    overallHitRate !== null && meanPredictedProbability !== null
      ? overallHitRate - meanPredictedProbability
      : null;

  return {
    totalRecorded,
    settledCount: settled.length,
    pendingCount,
    signalCount: signals.length,
    noTradeCount: noTrades.length,
    signalHits,
    signalHitRate,
    noTradeCounterfactualHitRate,
    overallHitRate,
    cumulativeSignalPnl: Number(cumulativeSignalPnl.toFixed(4)),
    peakSignalPnl: Number(peakSignalPnl.toFixed(4)),
    currentDrawdownUnits: Number(currentDrawdownUnits.toFixed(4)),
    maxDrawdownUnits: Number(maxDrawdownUnits.toFixed(4)),
    averageSignalEv: signals.length > 0 ? signalEvSum / signals.length : null,
    meanPredictedProbability,
    calibrationGap,
    brierScore: settled.length > 0 ? brierSum / settled.length : null,
    logLoss: settled.length > 0 ? logLossSum / settled.length : null,
    currentWinStreak: curWin,
    longestWinStreak: maxWin,
    longestLossStreak: maxLoss,
  };
}
