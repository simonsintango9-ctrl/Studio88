import { RotateCcw } from 'lucide-react';
import { useMarketStore } from '../../stores/useMarketStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { SimulationRegime } from '../../services/simulation/simulationEngine';
import type { ApiProtocolAdapter } from '../../types/market';
import { DIGITS, type Digit } from '../../types/quant';

export function SettingsView() {
  const {
    adapter,
    legacyAppId,
    maxBufferSize,
    staleThresholdMs,
    weights,
    thresholds,
    simulationConfig,
    setAdapter,
    setLegacyAppId,
    setMaxBufferSize,
    setStaleThresholdMs,
    updateWeights,
    resetWeights,
    updateThresholds,
    updateSimulationConfig,
  } = useSettingsStore();

  const { feedMode, switchProtocolAdapter, restartSimulationStream } = useMarketStore();

  const weightTotalPct = Math.round(
    (weights.historicalFrequency +
      weights.markovTransition +
      weights.multiWindowConsistency +
      weights.sequentialPatterns +
      weights.statisticalReliability +
      weights.dataQualityStability) *
      100,
  );

  return (
    <div className="space-y-6">
      {/* Deriv API Connection Configuration */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0D1322] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Deriv Market-Data Endpoint & Adapter Configuration
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Public market-data streams require no account token or password. Legacy v3 compatibility adapter is strictly isolated.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <label className="text-slate-300 font-medium block">Protocol Adapter</label>
            <select
              value={adapter}
              onChange={(e) => {
                const next = e.target.value as ApiProtocolAdapter;
                setAdapter(next);
                switchProtocolAdapter(next, legacyAppId);
              }}
              className="w-full px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100 font-mono"
            >
              <option value="v1-public">
                Current Official Public WS (wss://api.derivws.com/trading/v1/options/ws/public)
              </option>
              <option value="v3-legacy">
                Legacy Compatibility Adapter (wss://ws.derivws.com/websockets/v3)
              </option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-slate-300 font-medium block">
              Legacy Adapter App ID (only used when v3-legacy is selected)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={legacyAppId}
                onChange={(e) => setLegacyAppId(e.target.value)}
                disabled={adapter !== 'v3-legacy'}
                className="flex-1 px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100 font-mono disabled:opacity-45"
              />
              <button
                type="button"
                disabled={adapter !== 'v3-legacy'}
                onClick={() => switchProtocolAdapter(adapter, legacyAppId)}
                className="px-3.5 py-2 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-45 cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800/80 text-xs">
          <label className="space-y-1.5">
            <span className="text-slate-300 font-medium block">
              Rolling Buffer Capacity (ticks per market)
            </span>
            <input
              type="number"
              min={100}
              max={10000}
              step={100}
              value={maxBufferSize}
              onChange={(e) => setMaxBufferSize(Number(e.target.value) || 2000)}
              className="w-full px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100 font-mono"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300 font-medium block">
              Feed Freshness / Stale Threshold (ms)
            </span>
            <input
              type="number"
              min={3000}
              max={60000}
              step={1000}
              value={staleThresholdMs}
              onChange={(e) => setStaleThresholdMs(Number(e.target.value) || 15000)}
              className="w-full px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100 font-mono"
            />
          </label>
        </div>
      </section>

      {/* Analytical Signal Engine Weights & Thresholds */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0D1322] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Analytical Evidence Scoring Weights & Gates
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Configurable engineering weights (auto-normalized). Current sum: {weightTotalPct}%
            </p>
          </div>
          <button
            type="button"
            onClick={resetWeights}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {[
            { key: 'historicalFrequency', label: 'Historical Frequency' },
            { key: 'markovTransition', label: 'Markov Transition' },
            { key: 'multiWindowConsistency', label: 'Multi-Window Consistency' },
            { key: 'sequentialPatterns', label: 'Sequential Patterns' },
            { key: 'statisticalReliability', label: 'Statistical Reliability' },
            { key: 'dataQualityStability', label: 'Data Quality & Stability' },
          ].map((item) => {
            const k = item.key as keyof typeof weights;
            const pct = Math.round(weights[k] * 100);
            return (
              <div key={item.key} className="space-y-1.5 bg-[#080C16] p-3 rounded-lg border border-slate-800">
                <div className="flex justify-between">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono text-cyan-300">{pct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={pct}
                  onChange={(e) =>
                    updateWeights({ [k]: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-800/80 text-xs">
          <label className="space-y-1.5">
            <span className="text-slate-300 block">Minimum Sample Size (ticks)</span>
            <input
              type="number"
              min={25}
              max={500}
              value={thresholds.minSampleSize}
              onChange={(e) =>
                updateThresholds({ minSampleSize: Number(e.target.value) || 50 })
              }
              className="w-full px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100 font-mono"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300 block">Minimum Evidence Score Gate (0–100)</span>
            <input
              type="number"
              min={30}
              max={95}
              value={thresholds.minEvidenceScore}
              onChange={(e) =>
                updateThresholds({ minEvidenceScore: Number(e.target.value) || 55 })
              }
              className="w-full px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100 font-mono"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300 block">Significance Alpha (&alpha;)</span>
            <select
              value={thresholds.significanceAlpha}
              onChange={(e) =>
                updateThresholds({ significanceAlpha: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100 font-mono"
            >
              <option value={0.1}>0.10</option>
              <option value={0.05}>0.05 (Standard)</option>
              <option value={0.01}>0.01 (Strict)</option>
            </select>
          </label>
        </div>
      </section>

      {/* Simulation Regime Controls */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0D1322] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Simulation Engine Regime Controls
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Applies exclusively when Simulation Mode is active. Never mixes with live Deriv market buffers.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1.5">
            <span className="text-slate-300 block">Synthetic Regime</span>
            <select
              value={simulationConfig.regime}
              onChange={(e) => {
                updateSimulationConfig({ regime: e.target.value as SimulationRegime });
                if (feedMode === 'SIMULATION') restartSimulationStream();
              }}
              className="w-full px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100"
            >
              <option value="UNIFORM_RANDOM">Uniform Random (10% baseline)</option>
              <option value="BIASED_DIGIT">Controlled Biased Digit</option>
              <option value="CLUSTER_STREAK">Cluster / Streak Regime</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300 block">Biased Target Digit</span>
            <select
              value={simulationConfig.biasedDigit}
              disabled={simulationConfig.regime !== 'BIASED_DIGIT'}
              onChange={(e) => {
                updateSimulationConfig({ biasedDigit: Number(e.target.value) as Digit });
                if (feedMode === 'SIMULATION') restartSimulationStream();
              }}
              className="w-full px-3 py-2 rounded-md bg-[#080C16] border border-slate-800 text-slate-100 font-mono disabled:opacity-45"
            >
              {DIGITS.map((d) => (
                <option key={d} value={d}>
                  Digit {d}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300 block">
              Bias Probability ({Math.round(simulationConfig.biasStrength * 100)}%)
            </span>
            <input
              type="range"
              min={15}
              max={35}
              disabled={simulationConfig.regime !== 'BIASED_DIGIT'}
              value={Math.round(simulationConfig.biasStrength * 100)}
              onChange={(e) => {
                updateSimulationConfig({ biasStrength: Number(e.target.value) / 100 });
                if (feedMode === 'SIMULATION') restartSimulationStream();
              }}
              className="w-full accent-amber-400 disabled:opacity-45"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
