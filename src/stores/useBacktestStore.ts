import { create } from 'zustand';
import { DEFAULT_SYMBOL } from '../config/markets';
import { executeBacktestAsync } from '../engines/workerClient';
import type { TickRecord } from '../types/market';
import type { BacktestConfig, BacktestReport } from '../types/quant';
import { useMarketStore } from './useMarketStore';
import { useSettingsStore } from './useSettingsStore';

interface BacktestState {
  config: BacktestConfig;
  ticks: TickRecord[];
  report: BacktestReport | null;
  isLoading: boolean;
  error: string | null;

  updateConfig: (partial: Partial<BacktestConfig>) => void;
  runBacktest: () => Promise<void>;
}

export const useBacktestStore = create<BacktestState>((set, get) => ({
  config: {
    symbol: DEFAULT_SYMBOL,
    strategy: 'ENSEMBLE_EV',
    mode: 'MATCHES',
    targetDigit: 'AUTO_BEST',
    windowSize: 200,
    minSampleSize: 50,
    minScoreThreshold: 60,
    payoutMultiplier: 8.9,
    trainRatio: 0.7,
    totalTicksToFetch: 1000,
    stepSize: 2,
  },
  ticks: [],
  report: null,
  isLoading: false,
  error: null,

  updateConfig: (partial) =>
    set((s) => ({ config: { ...s.config, ...partial } })),

  runBacktest: async () => {
    const { config } = get();
    const marketStore = useMarketStore.getState();
    const settings = useSettingsStore.getState();

    set({ isLoading: true, error: null });

    try {
      const fetchedTicks = await marketStore.fetchLiveHistoryForBacktest(
        config.symbol,
        config.totalTicksToFetch,
      );

      if (fetchedTicks.length < config.minSampleSize + 10) {
        throw new Error(
          `Retrieved only ${fetchedTicks.length} ticks; need at least ${config.minSampleSize + 10} ticks for walk-forward backtesting.`,
        );
      }

      const report = await executeBacktestAsync(
        fetchedTicks,
        config,
        settings.weights,
        settings.thresholds,
        marketStore.feedMode,
      );

      set({
        ticks: fetchedTicks,
        report,
        isLoading: false,
      });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Backtest execution failed.',
      });
    }
  },
}));
