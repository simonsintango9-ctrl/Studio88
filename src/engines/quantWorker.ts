import { runCausalBacktest } from './backtestEngine';
import type { FeedMode, TickRecord } from '../types/market';
import type {
  BacktestConfig,
  BacktestReport,
  SignalThresholds,
  SignalWeights,
} from '../types/quant';

export interface BacktestWorkerRequest {
  id: string;
  type: 'RUN_BACKTEST';
  payload: {
    ticks: TickRecord[];
    config: BacktestConfig;
    weights: SignalWeights;
    thresholds: SignalThresholds;
    source: FeedMode;
  };
}

export interface BacktestWorkerResponse {
  id: string;
  type: 'BACKTEST_RESULT' | 'BACKTEST_ERROR';
  report?: BacktestReport;
  error?: string;
}

self.onmessage = (event: MessageEvent<BacktestWorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'RUN_BACKTEST') {
    try {
      const report = runCausalBacktest(
        msg.payload.ticks,
        msg.payload.config,
        msg.payload.weights,
        msg.payload.thresholds,
        msg.payload.source,
      );
      const res: BacktestWorkerResponse = {
        id: msg.id,
        type: 'BACKTEST_RESULT',
        report,
      };
      self.postMessage(res);
    } catch (err) {
      const res: BacktestWorkerResponse = {
        id: msg.id,
        type: 'BACKTEST_ERROR',
        error: err instanceof Error ? err.message : 'Backtest worker error',
      };
      self.postMessage(res);
    }
  }
};
