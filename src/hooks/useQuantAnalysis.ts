import { useMemo } from 'react';
import { analyzeDigitFrequencies } from '../engines/frequencyEngine';
import { analyzeMarkovTransitions } from '../engines/markovEngine';
import { analyzeSequentialPatterns } from '../engines/patternEngine';
import { runMatchesPredictionEngine } from '../engines/predictionEngine';
import { generateAnalyticalSignal } from '../engines/signalEngine';
import { runStatisticalTests } from '../engines/statisticalTests';
import { useMarketStore } from '../stores/useMarketStore';
import { usePredictionStore } from '../stores/usePredictionStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { Digit } from '../types/quant';

export function useQuantAnalysis() {
  const feedMode = useMarketStore((s) => s.feedMode);
  const selectedSymbol = useMarketStore((s) => s.selectedSymbol);
  const liveTicks = useMarketStore((s) => s.liveTicksBySymbol[s.selectedSymbol]);
  const simTicks = useMarketStore((s) => s.simTicksBySymbol[s.selectedSymbol]);
  const liveSymbols = useMarketStore((s) => s.liveSymbols);
  const simSymbols = useMarketStore((s) => s.simSymbols);

  const sampleWindow = useSettingsStore((s) => s.sampleWindow);
  const staleThresholdMs = useSettingsStore((s) => s.staleThresholdMs);
  const signalMode = useSettingsStore((s) => s.signalMode);
  const targetDigit = useSettingsStore((s) => s.targetDigit);
  const weights = useSettingsStore((s) => s.weights);
  const thresholds = useSettingsStore((s) => s.thresholds);

  const payoutMultiplier = usePredictionStore((s) => s.payoutMultiplier);
  const filterConfig = usePredictionStore((s) => s.filterConfig);

  const ticks = useMemo(
    () => (feedMode === 'LIVE' ? liveTicks ?? [] : simTicks ?? []),
    [feedMode, liveTicks, simTicks],
  );

  const activeMarketMeta = useMemo(() => {
    const catalog = feedMode === 'LIVE' ? liveSymbols : simSymbols;
    return catalog.find((m) => m.symbol === selectedSymbol) ?? null;
  }, [feedMode, liveSymbols, simSymbols, selectedSymbol]);

  const latestTick = ticks.length > 0 ? ticks[ticks.length - 1] : null;

  const { validDigits, all500Digits, dataQualityRatio, all500QualityRatio, precisionWarnings } =
    useMemo(() => {
      const digits: Digit[] = [];
      const digits500: Digit[] = [];
      let exactCount = 0;
      let exact500Count = 0;
      const warnings = new Set<string>();
      const recentSlice = ticks.slice(-sampleWindow);
      const slice500 = ticks.slice(-500);

      for (const t of recentSlice) {
        if (t.precisionWarning) warnings.add(t.precisionWarning);
        if (t.lastDigit !== null && t.precisionStatus !== 'INVALID') {
          digits.push(t.lastDigit);
          if (t.precisionStatus === 'EXACT') exactCount++;
        }
      }

      for (const t of slice500) {
        if (t.lastDigit !== null && t.precisionStatus !== 'INVALID') {
          digits500.push(t.lastDigit);
          if (t.precisionStatus === 'EXACT') exact500Count++;
        }
      }

      return {
        validDigits: digits,
        all500Digits: digits500,
        dataQualityRatio: recentSlice.length > 0 ? exactCount / recentSlice.length : 0,
        all500QualityRatio: slice500.length > 0 ? exact500Count / slice500.length : 0,
        precisionWarnings: Array.from(warnings),
      };
    }, [ticks, sampleWindow]);

  const isStale = useMemo(() => {
    if (!latestTick) return true;
    return Date.now() - latestTick.receivedAt > staleThresholdMs;
  }, [latestTick, staleThresholdMs]);

  const frequency = useMemo(
    () => analyzeDigitFrequencies(validDigits, selectedSymbol, sampleWindow),
    [validDigits, selectedSymbol, sampleWindow],
  );

  const markov = useMemo(
    () => analyzeMarkovTransitions(validDigits, sampleWindow),
    [validDigits, sampleWindow],
  );

  const patterns = useMemo(
    () => analyzeSequentialPatterns(validDigits, sampleWindow),
    [validDigits, sampleWindow],
  );

  const stats = useMemo(
    () => runStatisticalTests(validDigits, sampleWindow, thresholds.significanceAlpha),
    [validDigits, sampleWindow, thresholds.significanceAlpha],
  );

  const signal = useMemo(
    () =>
      generateAnalyticalSignal({
        symbol: selectedSymbol,
        digits: validDigits,
        windowSize: sampleWindow,
        mode: signalMode,
        targetDigit,
        weights,
        thresholds,
        dataQualityRatio,
        isStale,
        source: feedMode,
      }),
    [
      selectedSymbol,
      validDigits,
      sampleWindow,
      signalMode,
      targetDigit,
      weights,
      thresholds,
      dataQualityRatio,
      isStale,
      feedMode,
    ],
  );

  const prediction = useMemo(
    () =>
      runMatchesPredictionEngine({
        symbol: selectedSymbol,
        digits: all500Digits,
        latestEpoch: latestTick?.epoch ?? null,
        payoutMultiplier,
        minSampleSize: thresholds.minSampleSize,
        dataQualityRatio: all500QualityRatio,
        isStale,
        bayesianPriorWeight: filterConfig.bayesianPriorWeight,
        minModelAgreement: filterConfig.minModelAgreement,
        maxNormalizedEntropy: filterConfig.maxNormalizedEntropy,
        requireChiSquareSignificant: filterConfig.requireChiSquareSignificant,
        requirePositiveLowerBoundEv: filterConfig.requirePositiveLowerBoundEv,
        minExpectedValueEdge: filterConfig.minExpectedValueEdge,
      }),
    [
      selectedSymbol,
      all500Digits,
      latestTick?.epoch,
      payoutMultiplier,
      thresholds.minSampleSize,
      all500QualityRatio,
      isStale,
      filterConfig,
    ],
  );

  return {
    feedMode,
    selectedSymbol,
    activeMarketMeta,
    ticks,
    latestTick,
    validDigits,
    dataQualityRatio,
    precisionWarnings,
    isStale,
    frequency,
    markov,
    patterns,
    stats,
    signal,
    prediction,
  };
}
