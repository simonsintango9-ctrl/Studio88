import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { Play, AlertTriangle } from 'lucide-react';
import {
  ALL_PREFERRED_SYMBOLS,
  ANALYSIS_WINDOWS,
  type AnalysisWindow,
} from '../../config/markets';
import { useBacktestStore } from '../../stores/useBacktestStore';
import { useMarketStore } from '../../stores/useMarketStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { type SignalMode } from '../../types/quant';
import { formatCI, formatPercent, formatTimeUtc } from '../../utils/formatters';
import { EmptyState } from '../common/EmptyState';

export function HistoricalBacktestView() {
  const feedMode = useMarketStore((s) => s.feedMode);
  const connectionStatus = useMarketStore((s) => s.diagnostics.status);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const isLight = themeMode === 'high-contrast';
  const { config, report, isLoading, error, updateConfig, runBacktest } =
    useBacktestStore();

  const canRun = feedMode === 'SIMULATION' || connectionStatus === 'CONNECTED';

  return (
    <div className="space-y-6">
      {/* Configuration Header */}
      <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
              Historical Tick Analysis & Causal Walk-Forward Backtester
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Zero look-ahead bias: every signal at step t evaluates strictly prior ticks [t - W, t - 1] via off-thread Web Worker.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void runBacktest()}
            disabled={!canRun || isLoading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-cyan-700 hover:bg-cyan-800 text-white dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5" />
            {isLoading
              ? 'Fetching History & Evaluating…'
              : feedMode === 'SIMULATION'
                ? 'Run Simulated Backtest'
                : 'Fetch Live History & Run Backtest'}
          </button>
        </div>

        {/* Config Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800/80 text-xs">
          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">Strategy Engine</span>
            <select
              value={config.strategy ?? 'ENSEMBLE_EV'}
              onChange={(e) =>
                updateConfig({ strategy: e.target.value as 'ENSEMBLE_EV' | 'EVIDENCE_SCORE' })
              }
              className="w-full px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-950 dark:text-slate-100"
            >
              <option value="ENSEMBLE_EV">Ensemble + EV (Matches)</option>
              <option value="EVIDENCE_SCORE">Evidence Score (6-Factor)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">Market Symbol</span>
            <select
              value={config.symbol}
              onChange={(e) => updateConfig({ symbol: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-950 dark:text-slate-100 font-mono"
            >
              {ALL_PREFERRED_SYMBOLS.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">Mode</span>
            <select
              value={config.strategy === 'ENSEMBLE_EV' ? 'MATCHES' : config.mode}
              disabled={config.strategy === 'ENSEMBLE_EV'}
              onChange={(e) => updateConfig({ mode: e.target.value as SignalMode })}
              className="w-full px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-950 dark:text-slate-100 disabled:opacity-50"
            >
              <option value="DIFFERS">DIFFERS (90% base)</option>
              <option value="MATCHES">MATCHES (10% base)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">Lookback Window</span>
            <select
              value={config.windowSize}
              onChange={(e) =>
                updateConfig({ windowSize: Number(e.target.value) as AnalysisWindow })
              }
              className="w-full px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-950 dark:text-slate-100 font-mono"
            >
              {ANALYSIS_WINDOWS.map((w) => (
                <option key={w} value={w}>
                  {w} ticks
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">History Depth</span>
            <select
              value={config.totalTicksToFetch}
              onChange={(e) =>
                updateConfig({ totalTicksToFetch: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-950 dark:text-slate-100 font-mono"
            >
              <option value={300}>300 ticks</option>
              <option value={500}>500 ticks</option>
              <option value={1000}>1,000 ticks</option>
              <option value={2000}>2,000 ticks</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-700 dark:text-slate-400 block font-medium">In / Out-of-Sample Split</span>
            <select
              value={config.trainRatio}
              onChange={(e) =>
                updateConfig({ trainRatio: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-950 dark:text-slate-100 font-mono"
            >
              <option value={0.6}>60% / 40% OOS</option>
              <option value={0.7}>70% / 30% OOS</option>
              <option value={0.8}>80% / 20% OOS</option>
            </select>
          </label>
        </div>

        {!canRun && (
          <div className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/10 border border-amber-500/50 dark:border-amber-500/30 px-3 py-2 rounded-md">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Connect to the Deriv public WebSocket feed (or switch to Simulation Mode) to retrieve historical ticks.
            </span>
          </div>
        )}

        {error && (
          <div className="text-xs text-red-900 dark:text-red-300 bg-red-100 dark:bg-red-500/10 border border-red-400 dark:border-red-500/30 px-3 py-2 rounded-md">
            {error}
          </div>
        )}
      </section>

      {/* Report Output */}
      {!report ? (
        <EmptyState
          title="No Backtest Report Generated"
          description="Configure the market, strategy mode, and lookback window above, then click Run Backtest to evaluate out-of-sample classification accuracy, Brier score, and Log Loss."
          actionLabel={canRun ? 'Run Walk-Forward Backtest' : undefined}
          onAction={canRun ? () => void runBacktest() : undefined}
        />
      ) : (
        <>
          {/* Summary KPI Grid */}
          <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                Walk-Forward Evaluation Report — {report.config.symbol} ({report.source})
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                Loaded {report.totalTicksLoaded} ticks · Evaluated {report.totalObservationsEvaluated} steps ·{' '}
                {formatTimeUtc(report.generatedAt, true)}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 font-mono tabular-nums">
              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">Signals Emitted</div>
                <div className="text-lg font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
                  {report.totalAnalyticalSignals}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  {report.noSignalSteps} NO TRADE
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">Overall Hit Rate</div>
                <div className="text-lg font-semibold text-cyan-800 dark:text-cyan-300 mt-0.5">
                  {formatPercent(report.overallHitRate, 2)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  Base: {formatPercent(report.baselineHitRate, 1)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">In / Out-of-Sample</div>
                <div className="text-sm font-semibold text-slate-950 dark:text-slate-100 mt-1">
                  {formatPercent(report.inSampleHitRate, 1)} /{' '}
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {formatPercent(report.outOfSampleHitRate, 1)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  OOS n={report.outOfSampleSignals} · PnL{' '}
                  {(report.outOfSamplePnlUnits ?? 0) >= 0 ? '+' : ''}
                  {(report.outOfSamplePnlUnits ?? 0).toFixed(1)}u
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">Brier Score</div>
                <div className="text-lg font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
                  {report.brierScore !== null ? report.brierScore.toFixed(4) : '—'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">Lower is better</div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">Log Loss</div>
                <div className="text-lg font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
                  {report.logLoss !== null ? report.logLoss.toFixed(4) : '—'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">Cross-entropy</div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">Max DD / Miss Streak</div>
                <div className="text-lg font-semibold text-amber-700 dark:text-amber-300 mt-0.5">
                  -{report.maxDrawdownUnits.toFixed(2)}u ({report.maxConsecutiveMisses})
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  OOS DD: -{report.outOfSampleMaxDrawdownUnits.toFixed(2)}u · CI {formatCI(report.hitRateConfidenceInterval)}
                </div>
              </div>
            </div>

            {/* Chronological Quartile Chart */}
            {report.windowBreakdown.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80">
                <div className="text-xs font-medium text-slate-800 dark:text-slate-300 mb-2">
                  Chronological Quartile Hit Rate vs Uniform Baseline
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={report.windowBreakdown.map((b) => ({
                        segment: b.segment,
                        hitPct: Number((b.hitRate * 100).toFixed(2)),
                      }))}
                      margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={isLight ? '#cbd5e1' : '#1e293b'}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="segment"
                        stroke={isLight ? '#475569' : '#64748b'}
                        tick={{
                          fill: isLight ? '#0f172a' : '#cbd5e1',
                          fontSize: 11,
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <YAxis
                        stroke={isLight ? '#475569' : '#64748b'}
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{
                          fill: isLight ? '#334155' : '#94a3b8',
                          fontSize: 11,
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isLight ? '#ffffff' : '#080C16',
                          borderColor: isLight ? '#94a3b8' : '#334155',
                          color: isLight ? '#0f172a' : '#f1f5f9',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <ReferenceLine
                        y={report.baselineHitRate * 100}
                        stroke={isLight ? '#0e7490' : '#22d3ee'}
                        strokeDasharray="4 4"
                      />
                      <Bar
                        dataKey="hitPct"
                        fill={isLight ? '#047857' : '#10b981'}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Limitations */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
              {report.limitations.map((lim, i) => (
                <div key={i}>• {lim}</div>
              ))}
            </div>
          </section>

          {/* Recent Evaluated Observations */}
          {report.observations.length > 0 && (
            <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                Recent Evaluated Signal Steps (Last {report.observations.length})
              </h3>
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
                  <thead className="sticky top-0 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3 font-sans font-medium">Tick #</th>
                      <th className="py-2 px-2 font-sans font-medium">Time</th>
                      <th className="py-2 px-2 font-sans font-medium">Sample Split</th>
                      <th className="py-2 px-2 font-sans font-medium">Signal</th>
                      <th className="py-2 px-2 text-right font-sans font-medium">Score</th>
                      <th className="py-2 px-2 text-right font-sans font-medium">Est. Prob</th>
                      <th className="py-2 px-2 text-right font-sans font-medium">Actual Digit</th>
                      <th className="py-2 pl-2 text-right font-sans font-medium">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                    {report.observations
                      .slice()
                      .reverse()
                      .map((obs) => (
                        <tr key={obs.index}>
                          <td className="py-1.5 pr-3 text-slate-600 dark:text-slate-400">{obs.index}</td>
                          <td className="py-1.5 px-2 text-slate-800 dark:text-slate-300">
                            {formatTimeUtc(obs.epoch, false)}
                          </td>
                          <td className="py-1.5 px-2 font-sans text-[11px] text-slate-600 dark:text-slate-400">
                            {obs.isOutOfSample ? 'Out-of-Sample' : 'In-Sample'}
                          </td>
                          <td className="py-1.5 px-2 text-slate-900 dark:text-slate-200">
                            {obs.predictedMode} D{obs.targetDigit}
                          </td>
                          <td className="py-1.5 px-2 text-right text-cyan-800 dark:text-cyan-300 font-semibold">
                            {obs.analyticalScore.toFixed(1)}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-800 dark:text-slate-300">
                            {formatPercent(obs.estimatedProbability, 1)}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-950 dark:text-slate-100 font-semibold">
                            {obs.actualDigit}
                          </td>
                          <td
                            className={`py-1.5 pl-2 text-right font-sans font-semibold ${
                              obs.hit
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {obs.hit ? 'HIT' : 'MISS'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
