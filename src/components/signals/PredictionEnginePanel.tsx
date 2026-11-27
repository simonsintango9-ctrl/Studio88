import { BookmarkPlus, Ban, CheckCircle2, Trash2, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { usePredictionStore } from '../../stores/usePredictionStore';
import type { FeedMode, TickRecord } from '../../types/market';
import type { PredictionEngineOutput } from '../../types/quant';
import {
  formatCI,
  formatPercent,
  formatSignedPercent,
  formatTimeUtc,
} from '../../utils/formatters';

interface PredictionEnginePanelProps {
  prediction: PredictionEngineOutput;
  latestTick: TickRecord | null;
  feedMode: FeedMode;
}

export function PredictionEnginePanel({
  prediction,
  latestTick,
  feedMode,
}: PredictionEnginePanelProps) {
  const [showFilters, setShowFilters] = useState(false);

  const payoutMultiplier = usePredictionStore((s) => s.payoutMultiplier);
  const filterConfig = usePredictionStore((s) => s.filterConfig);
  const autoRecordOnTick = usePredictionStore((s) => s.autoRecordOnTick);
  const predictions = usePredictionStore((s) => s.predictions);
  const performance = usePredictionStore((s) => s.performance);
  const setPayoutMultiplier = usePredictionStore((s) => s.setPayoutMultiplier);
  const updateFilterConfig = usePredictionStore((s) => s.updateFilterConfig);
  const setAutoRecordOnTick = usePredictionStore((s) => s.setAutoRecordOnTick);
  const recordPrediction = usePredictionStore((s) => s.recordPrediction);
  const clearPredictions = usePredictionStore((s) => s.clearPredictions);

  const isSignal = prediction.recommendation === 'SIGNAL';
  const top = prediction.topCandidate;

  return (
    <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
            Multi-Algorithm Matches Prediction, Expected Value & Signal Filtering
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            Ticks: {prediction.sampleSize} · Windows: [{prediction.windowsAnalyzed.join(', ') || '<25'}] · Confidence Score:{' '}
            {prediction.confidenceScore.toFixed(1)}/100 (σ={(prediction.recentFrequencyStdDev * 100).toFixed(2)}%, Entropy Wt {(prediction.entropyWeight * 100).toFixed(0)}%) · Break-even:{' '}
            {formatPercent(prediction.breakevenProbability, 2)} · Entropy:{' '}
            {(prediction.normalizedEntropy * 100).toFixed(1)}% · Chi2 p={prediction.chiSquarePValue.toFixed(4)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 px-3 py-1.5 rounded-md">
            <span className="text-slate-700 dark:text-slate-400">Matches Payout:</span>
            <select
              aria-label="Matches payout multiplier"
              value={payoutMultiplier}
              onChange={(e) => setPayoutMultiplier(Number(e.target.value))}
              className="bg-transparent text-cyan-800 dark:text-cyan-300 font-mono font-semibold focus:outline-none"
            >
              <option value={8.5}>8.50x (11.76% BE)</option>
              <option value={8.9}>8.90x (11.24% BE)</option>
              <option value={9.09}>9.09x (11.00% BE)</option>
              <option value={9.5}>9.50x (10.53% BE)</option>
              <option value={10.0}>10.00x (10.00% Fair)</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border transition-colors cursor-pointer ${
              showFilters
                ? 'bg-cyan-700 text-white border-cyan-700 dark:bg-cyan-500/15 dark:border-cyan-500/40 dark:text-cyan-300 font-semibold'
                : 'bg-slate-100 dark:bg-[#080C16] border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Signal Filters & Smoothing</span>
          </button>
        </div>
      </div>

      {/* Expandable Signal Filtering & Bayesian Prior Controls */}
      {showFilters && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-xs">
          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">
              Bayesian Prior Weight (&alpha;={filterConfig.bayesianPriorWeight})
            </span>
            <input
              type="range"
              min={20}
              max={300}
              step={10}
              value={filterConfig.bayesianPriorWeight}
              onChange={(e) =>
                updateFilterConfig({ bayesianPriorWeight: Number(e.target.value) })
              }
              className="w-full accent-cyan-700 dark:accent-cyan-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">
              Min Model Agreement ({Math.round(filterConfig.minModelAgreement * 100)}%)
            </span>
            <input
              type="range"
              min={20}
              max={90}
              step={5}
              value={Math.round(filterConfig.minModelAgreement * 100)}
              onChange={(e) =>
                updateFilterConfig({
                  minModelAgreement: Number(e.target.value) / 100,
                })
              }
              className="w-full accent-cyan-700 dark:accent-cyan-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">
              Max Entropy Filter ({(filterConfig.maxNormalizedEntropy * 100).toFixed(1)}%)
            </span>
            <input
              type="range"
              min={90}
              max={100}
              step={0.5}
              value={filterConfig.maxNormalizedEntropy * 100}
              onChange={(e) =>
                updateFilterConfig({
                  maxNormalizedEntropy: Number(e.target.value) / 100,
                })
              }
              className="w-full accent-cyan-700 dark:accent-cyan-400"
            />
          </label>

          <label className="flex items-center gap-2 text-slate-800 dark:text-slate-300 cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={filterConfig.requireChiSquareSignificant}
              onChange={(e) =>
                updateFilterConfig({ requireChiSquareSignificant: e.target.checked })
              }
              className="accent-cyan-700 dark:accent-cyan-400"
            />
            <span>Require Chi-Square p &lt; 0.05</span>
          </label>

          <label className="flex items-center gap-2 text-slate-800 dark:text-slate-300 cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={filterConfig.requirePositiveLowerBoundEv}
              onChange={(e) =>
                updateFilterConfig({ requirePositiveLowerBoundEv: e.target.checked })
              }
              className="accent-cyan-700 dark:accent-cyan-400"
            />
            <span>Require 95% LB EV &gt; 0</span>
          </label>
        </div>
      )}

      {/* Recommendation Decision Card */}
      <div
        className={`rounded-lg border p-4 space-y-3 ${
          isSignal
            ? 'border-emerald-600/50 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/5'
            : 'border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-[#080C16]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {isSignal ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <Ban className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
            )}
            <div>
              <div className="font-display text-lg font-bold text-slate-950 dark:text-slate-100">
                {isSignal
                  ? `MATCHES SIGNAL — Digit ${prediction.recommendedDigit}`
                  : 'NO TRADE RECOMMENDATION'}
              </div>
              <div className="text-xs text-slate-700 dark:text-slate-400">
                {prediction.uncertaintySummary}
              </div>
            </div>
          </div>

          {top && (
            <div className="flex items-center gap-5 font-mono tabular-nums shrink-0">
              <div className="text-right">
                <div className="text-[11px] text-slate-600 dark:text-slate-400">Top Candidate</div>
                <div className="text-base font-bold text-cyan-800 dark:text-cyan-300">
                  Digit {top.digit} ({formatPercent(top.ensembleProbability, 2)})
                </div>
              </div>
              <div className="h-8 w-px bg-slate-300 dark:bg-slate-800" />
              <div className="text-right">
                <div className="text-[11px] text-slate-600 dark:text-slate-400">Point / Lower EV</div>
                <div
                  className={`text-sm font-semibold ${
                    top.expectedValuePoint > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {formatSignedPercent(top.expectedValuePoint, 2)} /{' '}
                  {formatSignedPercent(top.expectedValueLowerBound, 2)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Multi-Window Trajectory for Top Candidate */}
        {top && (
          <div className="pt-2.5 border-t border-slate-300 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
            <div className="text-slate-700 dark:text-slate-400 font-sans font-medium">
              Top Digit {top.digit} Rolling Windows:
            </div>
            <div className="flex flex-wrap items-center gap-3 text-slate-800 dark:text-slate-300">
              <span>25t: {formatPercent(top.multiWindowProfile.window25, 1)}</span>
              <span>50t: {formatPercent(top.multiWindowProfile.window50, 1)}</span>
              <span>100t: {formatPercent(top.multiWindowProfile.window100, 1)}</span>
              <span>200t: {formatPercent(top.multiWindowProfile.window200, 1)}</span>
              <span>500t: {formatPercent(top.multiWindowProfile.window500, 1)}</span>
              <span className="text-cyan-800 dark:text-cyan-300 font-semibold">
                Momentum: {formatSignedPercent(top.shortTermMomentum, 2)}
              </span>
              <span className="text-slate-900 dark:text-slate-200 font-semibold">
                Stability: {(top.signalStability * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        )}

        {/* Signal Filter Gate Status Grid */}
        <div className="pt-2.5 border-t border-slate-300 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
          {prediction.filterChecks.map((fc) => (
            <div
              key={fc.name}
              className="px-2.5 py-1.5 rounded bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-slate-800/80"
            >
              <div className="flex items-center justify-between font-medium">
                <span className="text-slate-800 dark:text-slate-300">{fc.name}</span>
                <span
                  className={
                    fc.passed
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-amber-700 dark:text-amber-300 font-semibold'
                  }
                >
                  {fc.passed ? 'PASS' : 'BLOCKED'}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400 truncate mt-0.5" title={fc.detail}>
                {fc.detail}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 0-9 Ranked Probability & Expected Value Matrix */}
      <div className="overflow-x-auto">
        <div className="text-xs font-medium text-slate-800 dark:text-slate-300 mb-2">
          Ranked Matches Digit Candidates (0–9) — Bayesian Smoothing, Momentum, Markov & Ensemble EV
        </div>
        <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
          <thead>
            <tr className="text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
              <th className="py-2 pr-2 font-sans font-medium">Rank</th>
              <th className="py-2 px-2 font-sans font-medium">Digit</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Bayesian</th>
              <th className="py-2 px-2 text-right font-sans font-medium">EWMA</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Momentum</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Markov</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Z-Shrink</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Ensemble P</th>
              <th className="py-2 px-2 text-right font-sans font-medium">95% CI</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Point EV</th>
              <th className="py-2 px-2 text-right font-sans font-medium">95% LB EV</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Agree</th>
              <th className="py-2 pl-2 text-right font-sans font-medium">Stability</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
            {prediction.candidates.map((c) => (
              <tr
                key={c.digit}
                className={
                  c.rank === 1
                    ? 'bg-cyan-100/70 dark:bg-cyan-500/10'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/30'
                }
              >
                <td className="py-2 pr-2 text-slate-600 dark:text-slate-400">#{c.rank}</td>
                <td className="py-2 px-2 font-semibold text-slate-950 dark:text-slate-100">
                  Digit {c.digit}
                </td>
                <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                  {formatPercent(c.empiricalPosteriorProb, 2)}
                </td>
                <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                  {formatPercent(c.ewmaRecencyProb, 2)}
                </td>
                <td
                  className={`py-2 px-2 text-right ${
                    c.shortTermMomentum > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : c.shortTermMomentum < 0
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {formatSignedPercent(c.shortTermMomentum, 2)}
                </td>
                <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                  {formatPercent(c.markovConditionalProb, 2)}
                </td>
                <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                  {formatPercent(c.zShrinkageProb, 2)}
                </td>
                <td className="py-2 px-2 text-right font-semibold text-cyan-800 dark:text-cyan-300">
                  {formatPercent(c.ensembleProbability, 2)}
                </td>
                <td className="py-2 px-2 text-right text-slate-600 dark:text-slate-400">
                  {formatCI(c.confidenceInterval)}
                </td>
                <td
                  className={`py-2 px-2 text-right ${
                    c.expectedValuePoint > 0
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {formatSignedPercent(c.expectedValuePoint, 2)}
                </td>
                <td
                  className={`py-2 px-2 text-right ${
                    c.expectedValueLowerBound > 0
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {formatSignedPercent(c.expectedValueLowerBound, 2)}
                </td>
                <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                  {(c.modelAgreement * 100).toFixed(0)}%
                </td>
                <td className="py-2 pl-2 text-right text-slate-900 dark:text-slate-200">
                  {(c.signalStability * 100).toFixed(0)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Live Prediction Recorder & Measured Performance */}
      <div className="pt-4 border-t border-slate-300 dark:border-slate-800/80 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
              Live Prediction Recorder & Measured Next-Tick Performance
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Records forecasts and automatically settles each prediction against the next arriving tick.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 cursor-pointer text-slate-800 dark:text-slate-300">
              <input
                type="checkbox"
                checked={autoRecordOnTick}
                onChange={(e) => setAutoRecordOnTick(e.target.checked)}
                className="accent-cyan-700 dark:accent-cyan-400"
              />
              <span>Auto-Record Live Ticks</span>
            </label>

            <button
              type="button"
              disabled={!latestTick || !top}
              onClick={() => {
                if (latestTick) recordPrediction(prediction, latestTick, feedMode);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-700 hover:bg-cyan-800 text-white dark:bg-cyan-500/15 dark:border dark:border-cyan-500/40 dark:text-cyan-300 dark:hover:bg-cyan-500/25 font-semibold cursor-pointer disabled:opacity-45"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Record Now
            </button>

            <button
              type="button"
              disabled={predictions.length === 0}
              onClick={clearPredictions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-45"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>

        {/* Performance KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono tabular-nums text-xs">
          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Recorded / Settled</div>
            <div className="text-base font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
              {performance.totalRecorded} / {performance.settledCount}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500">
              {performance.pendingCount} pending
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Signal Hit Rate</div>
            <div className="text-base font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatPercent(performance.signalHitRate, 1)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500">
              {performance.signalHits}/{performance.signalCount} signals
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">NO TRADE Hit Rate</div>
            <div className="text-base font-semibold text-slate-900 dark:text-slate-200 mt-0.5">
              {formatPercent(performance.noTradeCounterfactualHitRate, 1)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500">
              {performance.noTradeCount} skipped
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Signal Sim PnL</div>
            <div
              className={`text-base font-semibold mt-0.5 ${
                performance.cumulativeSignalPnl >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {performance.cumulativeSignalPnl >= 0 ? '+' : ''}
              {performance.cumulativeSignalPnl.toFixed(2)}u
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500">1.00u stake/signal</div>
          </div>

          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Live Brier Score</div>
            <div className="text-base font-semibold text-cyan-800 dark:text-cyan-300 mt-0.5">
              {performance.brierScore !== null ? performance.brierScore.toFixed(4) : '—'}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500">
              LogLoss: {performance.logLoss !== null ? performance.logLoss.toFixed(3) : '—'}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Calibration & Drawdown</div>
            <div className="text-base font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
              {formatSignedPercent(performance.calibrationGap, 2)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500">
              Max DD: -{performance.maxDrawdownUnits.toFixed(2)}u
            </div>
          </div>
        </div>

        {/* Recorded Predictions Table */}
        {predictions.length > 0 && (
          <div className="overflow-x-auto max-h-60 overflow-y-auto">
            <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
              <thead className="sticky top-0 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-2 font-sans font-medium">Time</th>
                  <th className="py-2 px-2 font-sans font-medium">Market</th>
                  <th className="py-2 px-2 font-sans font-medium">Decision</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Target</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Est. P</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">EV</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Actual</th>
                  <th className="py-2 pl-2 text-right font-sans font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                {predictions.slice(0, 30).map((p) => (
                  <tr key={p.id}>
                    <td className="py-1.5 pr-2 text-slate-600 dark:text-slate-400">
                      {formatTimeUtc(p.recordedAt, true)}
                    </td>
                    <td className="py-1.5 px-2 text-slate-800 dark:text-slate-300">
                      {p.symbol} ({p.source === 'SIMULATION' ? 'SIM' : 'LIVE'})
                    </td>
                    <td
                      className={`py-1.5 px-2 font-sans font-medium ${
                        p.recommendation === 'SIGNAL'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {p.recommendation}
                    </td>
                    <td className="py-1.5 px-2 text-right text-cyan-800 dark:text-cyan-300 font-semibold">
                      D{p.targetDigit}
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-900 dark:text-slate-200">
                      {formatPercent(p.estimatedProbability, 2)}
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-800 dark:text-slate-300">
                      {formatSignedPercent(p.expectedValue, 1)}
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-950 dark:text-slate-100">
                      {p.actualDigit !== undefined ? `D${p.actualDigit}` : '—'}
                    </td>
                    <td className="py-1.5 pl-2 text-right font-sans font-semibold">
                      {p.status === 'PENDING' ? (
                        <span className="text-slate-600 dark:text-slate-400">PENDING</span>
                      ) : p.hit ? (
                        <span className="text-emerald-700 dark:text-emerald-400">HIT</span>
                      ) : (
                        <span className="text-red-700 dark:text-red-400">MISS</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
