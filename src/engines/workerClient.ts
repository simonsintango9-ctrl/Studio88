import { runCausalBacktest } from './backtestEngine';
import type { BacktestWorkerRequest, BacktestWorkerResponse } from './quantWorker';
import type { FeedMode, TickRecord } from '../types/market';
import type {
  BacktestConfig,
  BacktestReport,
  SignalThresholds,
  SignalWeights,
} from '../types/quant';

let workerInstance: Worker | null = null;
const pending = new Map<
  string,
  { resolve: (r: BacktestReport) => void; reject: (e: Error) => void }
>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./quantWorker.ts', import.meta.url), {
        type: 'module',
      });
      workerInstance.onmessage = (e: MessageEvent<BacktestWorkerResponse>) => {
        const res = e.data;
        const entry = pending.get(res.id);
        if (!entry) return;
        pending.delete(res.id);
        if (res.type === 'BACKTEST_RESULT' && res.report) {
          entry.resolve(res.report);
        } else {
          entry.reject(new Error(res.error || 'Worker backtest failed'));
        }
      };
      workerInstance.onerror = () => {
        for (const [id, entry] of pending.entries()) {
          pending.delete(id);
          entry.reject(new Error('Quantitative Web Worker crashed.'));
        }
        workerInstance = null;
      };
    } catch {
      return null;
    }
  }
  return workerInstance;
}

export async function executeBacktestAsync(
  ticks: TickRecord[],
  config: BacktestConfig,
  weights: SignalWeights,
  thresholds: SignalThresholds,
  source: FeedMode,
): Promise<BacktestReport> {
  const worker = getWorker();
  if (!worker) {
    return runCausalBacktest(ticks, config, weights, thresholds, source);
  }

  const id = `bt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return new Promise<BacktestReport>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const req: BacktestWorkerRequest = {
      id,
      type: 'RUN_BACKTEST',
      payload: { ticks, config, weights, thresholds, source },
    };
    worker.postMessage(req);
  });
}
