import { create } from 'zustand';
import {
  computePredictionPerformance,
  settlePendingPredictions,
} from '../engines/performanceTracker';
import type { FeedMode, TickRecord } from '../types/market';
import type {
  PredictionEngineOutput,
  PredictionPerformanceMetrics,
  RecordedPrediction,
  SignalFilterConfig,
} from '../types/quant';

interface PredictionStoreState {
  payoutMultiplier: number; // Typical Deriv Matches payout ~8.90x total return per 1.0 stake
  filterConfig: SignalFilterConfig;
  autoRecordOnTick: boolean;
  predictions: RecordedPrediction[];
  performance: PredictionPerformanceMetrics;
  lastProcessedTickIdBySymbol: Record<string, string>;

  setPayoutMultiplier: (mult: number) => void;
  updateFilterConfig: (partial: Partial<SignalFilterConfig>) => void;
  setAutoRecordOnTick: (enabled: boolean) => void;
  recordPrediction: (
    output: PredictionEngineOutput,
    latestTick: TickRecord,
    source: FeedMode,
  ) => void;
  onTickReceived: (
    latestTick: TickRecord,
    output: PredictionEngineOutput | null,
    source: FeedMode,
  ) => void;
  clearPredictions: () => void;
}

const MAX_RECORDED_PREDICTIONS = 250;

export const usePredictionStore = create<PredictionStoreState>((set, get) => ({
  payoutMultiplier: 8.9,
  filterConfig: {
    bayesianPriorWeight: 120,
    minModelAgreement: 0.45,
    maxNormalizedEntropy: 1.0,
    requireChiSquareSignificant: false,
    requirePositiveLowerBoundEv: true,
    minExpectedValueEdge: 0.0,
  },
  autoRecordOnTick: true,
  predictions: [],
  performance: computePredictionPerformance([]),
  lastProcessedTickIdBySymbol: {},

  setPayoutMultiplier: (mult) =>
    set({ payoutMultiplier: Math.max(1.1, Math.min(20, mult)) }),

  updateFilterConfig: (partial) =>
    set((s) => ({ filterConfig: { ...s.filterConfig, ...partial } })),

  setAutoRecordOnTick: (autoRecordOnTick) => set({ autoRecordOnTick }),

  recordPrediction: (output, latestTick, source) => {
    const top = output.topCandidate;
    if (!top) return;

    const alreadyRecordedForBase = get().predictions.some(
      (p) => p.symbol === output.symbol && p.baseTickId === latestTick.id,
    );
    if (alreadyRecordedForBase) return;

    const entry: RecordedPrediction = {
      id: `pred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      symbol: output.symbol,
      source,
      baseTickId: latestTick.id,
      baseEpoch: latestTick.epoch,
      recordedAt: Date.now(),
      sampleSize: output.sampleSize,
      recommendation: output.recommendation,
      targetDigit: top.digit,
      estimatedProbability: top.ensembleProbability,
      confidenceInterval: top.confidenceInterval,
      expectedValue: top.expectedValuePoint,
      payoutMultiplier: output.payoutMultiplier,
      status: 'PENDING',
    };

    const next = [entry, ...get().predictions].slice(0, MAX_RECORDED_PREDICTIONS);
    set({
      predictions: next,
      performance: computePredictionPerformance(next),
    });
  },

  onTickReceived: (latestTick, output, source) => {
    const state = get();
    const lastId = state.lastProcessedTickIdBySymbol[latestTick.symbol];
    if (lastId === latestTick.id) return;

    const { updated, newlySettledCount } = settlePendingPredictions(
      state.predictions,
      latestTick,
    );

    let nextPredictions = updated;

    if (
      state.autoRecordOnTick &&
      !latestTick.isHistorical &&
      output &&
      output.topCandidate &&
      output.sampleSize >= 25
    ) {
      const alreadyRecorded = nextPredictions.some(
        (p) => p.symbol === output.symbol && p.baseTickId === latestTick.id,
      );
      if (!alreadyRecorded) {
        const entry: RecordedPrediction = {
          id: `pred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          symbol: output.symbol,
          source,
          baseTickId: latestTick.id,
          baseEpoch: latestTick.epoch,
          recordedAt: Date.now(),
          sampleSize: output.sampleSize,
          recommendation: output.recommendation,
          targetDigit: output.topCandidate.digit,
          estimatedProbability: output.topCandidate.ensembleProbability,
          confidenceInterval: output.topCandidate.confidenceInterval,
          expectedValue: output.topCandidate.expectedValuePoint,
          payoutMultiplier: output.payoutMultiplier,
          status: 'PENDING',
        };
        nextPredictions = [entry, ...nextPredictions].slice(
          0,
          MAX_RECORDED_PREDICTIONS,
        );
      }
    }

    if (newlySettledCount > 0 || nextPredictions !== state.predictions || lastId !== latestTick.id) {
      set({
        predictions: nextPredictions,
        performance: computePredictionPerformance(nextPredictions),
        lastProcessedTickIdBySymbol: {
          ...state.lastProcessedTickIdBySymbol,
          [latestTick.symbol]: latestTick.id,
        },
      });
    }
  },

  clearPredictions: () =>
    set({
      predictions: [],
      performance: computePredictionPerformance([]),
    }),
}));
