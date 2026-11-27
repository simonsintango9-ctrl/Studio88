import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Brain,
  CheckCircle2,
  Database,
  Play,
  Radio,
  ShieldCheck,
  Target,
  TrendingDown,
} from 'lucide-react';
import { ANALYSIS_WINDOWS, type AnalysisWindow } from '../../config/markets';
import { useBacktestStore } from '../../stores/useBacktestStore';
import { useMarketStore } from '../../stores/useMarketStore';
import { usePredictionStore } from '../../stores/usePredictionStore';
import { useScannerStore } from '../../stores/useScannerStore';
import type {
  ConnectionDiagnostics,
  FeedMode,
  TickRecord,
} from '../../types/market';
import type {
  AnalyticalSignal,
  Digit,
  FrequencyAnalysisResult,
  MarkovAnalysisResult,
  PatternAnalysisResult,
  PredictionEngineOutput,
  SignalMode,
  SignalSensitivity,
  StatisticalTestsResult,
} from '../../types/quant';
import {
  formatAgeMs,
  formatPercent,
  formatSignedPercent,
  formatTimeUtc,
} from '../../utils/formatters';
import { MarkovHeatmap } from '../charts/MarkovHeatmap';
import { MatchesDiffersWorkbench } from '../signals/MatchesDiffersWorkbench';
import { PredictionEnginePanel } from '../signals/PredictionEnginePanel';
import { DigitIntelligencePanel } from './DigitIntelligencePanel';
import { PatternMonitorPanel } from './PatternMonitorPanel';
import { StatisticalTestingPanel } from './StatisticalTestingPanel';

export type AnalysisPillarId =
  | 'live_tick'
  | 'ai_statistical'
  | 'market_intel'
  | 'matches_signal'
  | 'risk_performance';

interface AdvancedAnalysisModuleProps {
  symbol: string;
  feedMode: FeedMode;
  diagnostics: ConnectionDiagnostics;
  ticks: TickRecord[];
  latestTick: TickRecord | null;
  sampleWindow: AnalysisWindow;
  onSelectWindow: (w: AnalysisWindow) => void;
  maxBufferSize: number;
  dataQualityRatio: number;
  frequency: FrequencyAnalysisResult;
  markov: MarkovAnalysisResult;
  patterns: PatternAnalysisResult;
  stats: StatisticalTestsResult;
  signal: AnalyticalSignal;
  prediction: PredictionEngineOutput;
  signalMode: SignalMode;
  onChangeSignalMode: (mode: SignalMode) => void;
  targetDigit: Digit | 'AUTO_BEST';
  onChangeTargetDigit: (digit: Digit | 'AUTO_BEST') => void;
  sensitivity: SignalSensitivity;
  onChangeSensitivity: (s: SignalSensitivity) => void;
  onOpenBacktesterTab: () => void;
}

const PILLARS: Array<{
  id: AnalysisPillarId;
  num: string;
  label: string;
  icon: typeof Radio;
}> = [
  { id: 'live_tick', num: '01', label: 'Live Tick Intelligence', icon: Radio },
  { id: 'ai_statistical', num: '02', label: 'AI Statistical Engine', icon: Brain },
  { id: 'market_intel', num: '03', label: 'Market Intelligence', icon: BarChart3 },
  { id: 'matches_signal', num: '04', label: 'Matches Signal Generator', icon: Target },
  { id: 'risk_performance', num: '05', label: 'Risk & Performance', icon: ShieldCheck },
];

export function AdvancedAnalysisModule({
  symbol,
  feedMode,
  diagnostics,
  ticks,
  latestTick,
  sampleWindow,
  onSelectWindow,
  maxBufferSize,
  dataQualityRatio,
  frequency,
  markov,
  patterns,
  stats,
  signal,
  prediction,
  signalMode,
  onChangeSignalMode,
  targetDigit,
  onChangeTargetDigit,
  sensitivity,
  onChangeSensitivity,
  onOpenBacktesterTab,
}: AdvancedAnalysisModuleProps) {
  const [activePillar, setActivePillar] =
    useState<AnalysisPillarId>('matches_signal');

  const autoSelectEnabled = useScannerStore((s) => s.autoSelectEnabled);
  const scannerEntries = useScannerStore((s) => s.entries);
  const setAutoSelectEnabled = useScannerStore((s) => s.setAutoSelectEnabled);
  const selectBestScannedMarket = useScannerStore(
    (s) => s.selectBestScannedMarket,
  );
  const selectMarket = useMarketStore((s) => s.selectMarket);

  const performance = usePredictionStore((s) => s.performance);
  const predictions = usePredictionStore((s) => s.predictions);

  const backtestReport = useBacktestStore((s) => s.report);
  const isBacktesting = useBacktestStore((s) => s.isLoading);
  const runBacktest = useBacktestStore((s) => s.runBacktest);
  const updateBacktestConfig = useBacktestStore((s) => s.updateConfig);

  const recentAuditTicks = ticks.slice(-12).reverse();
  const topScanned = scannerEntries[0] ?? null;

  return (
    <section
      aria-label="Advanced Analysis Module"
      className="space-y-4 pt-2 border-t border-slate-300 dark:border-slate-800/80"
    >
      {/* Module Header + 5-Pillar Tab Strip */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-950 dark:text-slate-100">
            Advanced Quantitative Analysis Module
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Five-pillar institutional workflow covering live extraction, statistical modeling, regime diagnostics, gated signal generation, and drawdown monitoring.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Advanced analysis pillars"
          className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-slate-800 overflow-x-auto"
        >
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            const active = activePillar === pillar.id;
            return (
              <button
                key={pillar.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActivePillar(pillar.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#DC2626] text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono text-[11px] opacity-80">{pillar.num}.</span>
                <span>{pillar.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* PILLAR 1: LIVE TICK INTELLIGENCE */}
      {activePillar === 'live_tick' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* WebSocket & Stream Status */}
            <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  Live WebSocket Connection
                </h3>
                <span className="text-xs font-mono font-semibold text-cyan-800 dark:text-cyan-300">
                  {feedMode === 'LIVE' ? diagnostics.status : 'SIMULATION'}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <div>
                  <dt className="font-sans text-slate-600 dark:text-slate-400">Adapter</dt>
                  <dd className="text-slate-950 dark:text-slate-100 mt-0.5">{diagnostics.adapter}</dd>
                </div>
                <div>
                  <dt className="font-sans text-slate-600 dark:text-slate-400">RTT Latency</dt>
                  <dd className="text-slate-950 dark:text-slate-100 mt-0.5">
                    {diagnostics.latencyMs !== null ? `${diagnostics.latencyMs} ms` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-slate-600 dark:text-slate-400">Messages</dt>
                  <dd className="text-slate-950 dark:text-slate-100 mt-0.5">{diagnostics.messagesReceived}</dd>
                </div>
                <div>
                  <dt className="font-sans text-slate-600 dark:text-slate-400">Deduplicated / Invalid</dt>
                  <dd className="text-slate-950 dark:text-slate-100 mt-0.5">
                    {diagnostics.duplicateTicksDropped} / {diagnostics.invalidTicksRejected}
                  </dd>
                </div>
              </dl>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-500 truncate pt-1">
                {diagnostics.endpointUrl}
              </div>
            </div>

            {/* Automatic Market Selection */}
            <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  Automatic Market Selection
                </h3>
                <button
                  type="button"
                  onClick={() => setAutoSelectEnabled(!autoSelectEnabled)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                    autoSelectEnabled
                      ? 'bg-emerald-100 border-emerald-500 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300 font-semibold'
                      : 'bg-slate-100 dark:bg-[#080C16] border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-400'
                  }`}
                >
                  Auto-Switch: {autoSelectEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Scans monitored Deriv symbols by freshness, sample sufficiency, chi-square significance, and evidence rank score.
              </p>
              <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <div>
                  <div className="font-sans text-slate-600 dark:text-slate-400">Active Symbol</div>
                  <div className="text-sm font-bold text-cyan-800 dark:text-cyan-300">{symbol}</div>
                </div>
                <div className="text-right">
                  <div className="font-sans text-slate-600 dark:text-slate-400">Top Scanned</div>
                  <div className="text-sm font-bold text-slate-950 dark:text-slate-100">
                    {topScanned ? `${topScanned.symbol} (${topScanned.rankScore.toFixed(1)})` : 'Not scanned'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    selectBestScannedMarket();
                  }}
                  className="flex-1 py-2 px-3 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Auto-Select Top Market
                </button>
                {topScanned && topScanned.symbol !== symbol && (
                  <button
                    type="button"
                    onClick={() => selectMarket(topScanned.symbol)}
                    className="py-2 px-3 rounded-md bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Switch to {topScanned.symbol}
                  </button>
                )}
              </div>
            </div>

            {/* Tick History Management */}
            <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  Tick History Management
                </h3>
                <Database className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <div>
                  <div className="font-sans text-slate-600 dark:text-slate-400">Buffered Ticks</div>
                  <div className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                    {ticks.length} / {maxBufferSize}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-slate-600 dark:text-slate-400">Exact Precision</div>
                  <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    {ticks.length > 0 ? `${(dataQualityRatio * 100).toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-slate-600 dark:text-slate-400">Latest Epoch</div>
                  <div className="text-slate-900 dark:text-slate-200">
                    {latestTick ? formatTimeUtc(latestTick.epoch, false) : '—'}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-slate-600 dark:text-slate-400">Feed Age</div>
                  <div className="text-slate-900 dark:text-slate-200">
                    {latestTick ? formatAgeMs(latestTick.receivedAt) : '—'}
                  </div>
                </div>
              </div>
              <div className="pt-1">
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mb-1.5">
                  Active Analysis Window
                </div>
                <div className="flex flex-wrap gap-1">
                  {ANALYSIS_WINDOWS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onSelectWindow(w)}
                      className={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                        sampleWindow === w
                          ? 'bg-[#DC2626] text-white font-semibold'
                          : 'bg-slate-100 dark:bg-[#080C16] text-slate-700 dark:text-slate-400 border border-slate-300 dark:border-slate-800 hover:text-slate-950 dark:hover:text-slate-200'
                      }`}
                    >
                      {w}t
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Real-Time Precision Digit Extraction Audit */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                Real-Time String-Safe Digit Extraction Stream ({symbol})
              </h3>
              <span className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                Last {recentAuditTicks.length} ticks
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
                <thead>
                  <tr className="text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
                    <th className="py-2 pr-3 font-sans font-medium">Time (UTC)</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">Formatted Quote</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">Precision</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">Extracted Digit</th>
                    <th className="py-2 pl-2 text-right font-sans font-medium">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                  {recentAuditTicks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-600 dark:text-slate-500 font-sans">
                        Awaiting live or simulated ticks…
                      </td>
                    </tr>
                  ) : (
                    recentAuditTicks.map((t) => (
                      <tr key={t.id}>
                        <td className="py-1.5 pr-3 text-slate-600 dark:text-slate-400">
                          {formatTimeUtc(t.epoch, false)}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-900 dark:text-slate-200">
                          {t.rawQuote}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-600 dark:text-slate-400">
                          {t.decimalPlaces ?? '?'} dp
                        </td>
                        <td className="py-1.5 px-2 text-right font-bold text-red-700 dark:text-red-400">
                          {t.lastDigit ?? '—'}
                        </td>
                        <td className="py-1.5 pl-2 text-right font-sans text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          {t.precisionStatus}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PILLAR 2: AI STATISTICAL ENGINE */}
      {activePillar === 'ai_statistical' && (
        <div className="space-y-5">
          {/* 4-Algorithm Architectural Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-4 space-y-1">
              <div className="text-slate-600 dark:text-slate-400">01. Bayesian Inference</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-950 dark:text-slate-100">
                Dirichlet Smoothed Posterior
              </div>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Shrinks empirical multi-window digit counts toward uniform 10% prior to suppress small-sample noise.
              </p>
            </div>
            <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-4 space-y-1">
              <div className="text-slate-600 dark:text-slate-400">02. Markov Chain Modelling</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-950 dark:text-slate-100">
                10×10 Order-1 Matrix (V={markov.cramersV.toFixed(3)})
              </div>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Estimates conditional P(d_t+1 | d_t={prediction.latestDigit ?? '?'}) across {markov.transitionCount} transitions.
              </p>
            </div>
            <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-4 space-y-1">
              <div className="text-slate-600 dark:text-slate-400">03. Ensemble Prediction</div>
              <div className="font-mono tabular-nums text-base font-semibold text-cyan-800 dark:text-cyan-300">
                4-Model Normalized Blend
              </div>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Combines Bayesian (35%), Markov (25%), EWMA Momentum (20%), and Z-Shrinkage (20%), summing strictly to 100%.
              </p>
            </div>
            <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-4 space-y-1">
              <div className="text-slate-600 dark:text-slate-400">04. Rolling Windows & Entropy</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-950 dark:text-slate-100">
                H={(stats.entropy.normalized * 100).toFixed(1)}% · [{prediction.windowsAnalyzed.join('/') || '<25'}]
              </div>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Tracks 25, 50, 100, 200, and 500 tick horizons alongside Shannon entropy and Chi-square significance.
              </p>
            </div>
          </div>

          <StatisticalTestingPanel stats={stats} />
        </div>
      )}

      {/* PILLAR 3: MARKET INTELLIGENCE */}
      {activePillar === 'market_intel' && (
        <div className="space-y-5">
          <DigitIntelligencePanel frequency={frequency} />

          {/* Short-Term (25t) vs Long-Term (500t) Comparison Table */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  Short-Term (25t) vs Long-Term (500t) Regime Comparison
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Compares immediate short-window digit velocity against long-horizon empirical baseline across digits 0–9.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                Sample: {prediction.sampleSize} ticks
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
                <thead>
                  <tr className="text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
                    <th className="py-2 pr-2 font-sans font-medium">Digit</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">25t Short</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">50t</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">100t</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">200t</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">500t Long</th>
                    <th className="py-2 px-2 text-right font-sans font-medium">Short − Long</th>
                    <th className="py-2 pl-2 text-right font-sans font-medium">Momentum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                  {[...prediction.candidates]
                    .sort((a, b) => a.digit - b.digit)
                    .map((c) => {
                      const delta =
                        c.multiWindowProfile.window25 -
                        c.multiWindowProfile.window500;
                      return (
                        <tr key={c.digit}>
                          <td className="py-1.5 pr-2 font-semibold text-slate-950 dark:text-slate-100">
                            Digit {c.digit}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-900 dark:text-slate-200">
                            {formatPercent(c.multiWindowProfile.window25, 1)}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-600 dark:text-slate-400">
                            {formatPercent(c.multiWindowProfile.window50, 1)}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-600 dark:text-slate-400">
                            {formatPercent(c.multiWindowProfile.window100, 1)}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-600 dark:text-slate-400">
                            {formatPercent(c.multiWindowProfile.window200, 1)}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-900 dark:text-slate-200">
                            {formatPercent(c.multiWindowProfile.window500, 1)}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right ${
                              delta > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : delta < 0
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {formatSignedPercent(delta, 1)}
                          </td>
                          <td
                            className={`py-1.5 pl-2 text-right ${
                              c.shortTermMomentum > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : c.shortTermMomentum < 0
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {formatSignedPercent(c.shortTermMomentum, 2)}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <MarkovHeatmap
              markov={markov}
              latestDigit={frequency.latestDigit}
            />
            <PatternMonitorPanel patterns={patterns} />
          </div>
        </div>
      )}

      {/* PILLAR 4: MATCHES SIGNAL GENERATOR */}
      {activePillar === 'matches_signal' && (
        <div className="space-y-5">
          <PredictionEnginePanel
            prediction={prediction}
            latestTick={latestTick}
            feedMode={feedMode}
          />
          <MatchesDiffersWorkbench
            mode={signalMode}
            onChangeMode={onChangeSignalMode}
            targetDigit={targetDigit}
            onChangeTargetDigit={onChangeTargetDigit}
            sensitivity={sensitivity}
            onChangeSensitivity={onChangeSensitivity}
            signal={signal}
          />
        </div>
      )}

      {/* PILLAR 5: RISK & PERFORMANCE MONITORING */}
      {activePillar === 'risk_performance' && (
        <div className="space-y-5">
          {/* Drawdown & Risk Telemetry */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  Live Drawdown, Calibration & Risk Monitoring
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Tracks peak-to-trough signal drawdown, Brier calibration error, and out-of-sample stability.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isBacktesting}
                  onClick={() => {
                    updateBacktestConfig({ symbol, strategy: 'ENSEMBLE_EV' });
                    void runBacktest();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {isBacktesting ? 'Evaluating OOS…' : 'Run Quick OOS Backtest'}
                </button>
                <button
                  type="button"
                  onClick={onOpenBacktesterTab}
                  className="px-3 py-1.5 rounded-md bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Full Backtester
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono tabular-nums text-xs">
              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Current Drawdown</div>
                <div className="text-base font-semibold text-amber-700 dark:text-amber-300 mt-0.5 flex items-center gap-1">
                  <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                  -{performance.currentDrawdownUnits.toFixed(2)}u
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  Peak: +{performance.peakSignalPnl.toFixed(2)}u
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Max Live Drawdown</div>
                <div className="text-base font-semibold text-red-700 dark:text-red-400 mt-0.5">
                  -{performance.maxDrawdownUnits.toFixed(2)}u
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  Max Loss Streak: {performance.longestLossStreak}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Signal Accuracy</div>
                <div className="text-base font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {formatPercent(performance.signalHitRate, 1)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  {performance.signalHits}/{performance.signalCount} settled
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Brier & Log Loss</div>
                <div className="text-base font-semibold text-cyan-800 dark:text-cyan-300 mt-0.5">
                  {performance.brierScore !== null ? performance.brierScore.toFixed(4) : '—'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  LogLoss: {performance.logLoss !== null ? performance.logLoss.toFixed(3) : '—'}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">Calibration Gap</div>
                <div className="text-base font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
                  {formatSignedPercent(performance.calibrationGap, 2)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  Mean P: {formatPercent(performance.meanPredictedProbability, 1)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">OOS Backtest DD</div>
                <div className="text-base font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
                  {backtestReport ? `-${backtestReport.outOfSampleMaxDrawdownUnits.toFixed(2)}u` : '—'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  {backtestReport
                    ? `OOS Hit: ${formatPercent(backtestReport.outOfSampleHitRate, 1)}`
                    : 'Run backtest'}
                </div>
              </div>
            </div>

            {backtestReport && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-sans font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Latest Walk-Forward Report ({backtestReport.config.symbol}):
                </span>
                <span>
                  OOS Hit {formatPercent(backtestReport.outOfSampleHitRate, 1)} (n={backtestReport.outOfSampleSignals}) · OOS PnL{' '}
                  {(backtestReport.outOfSamplePnlUnits ?? 0) >= 0 ? '+' : ''}
                  {(backtestReport.outOfSamplePnlUnits ?? 0).toFixed(2)}u · Brier{' '}
                  {backtestReport.brierScore !== null ? backtestReport.brierScore.toFixed(4) : '—'}
                </span>
              </div>
            )}
          </div>

          {/* Signal Performance History Table */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                Signal Performance History ({predictions.length} recorded)
              </h3>
              <Activity className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            </div>

            {predictions.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                No recorded signals yet. Live ticks auto-record or click Generate Signal in the Command Deck to evaluate performance.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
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
                      <th className="py-2 pl-2 text-right font-sans font-medium">PnL / Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                    {predictions.slice(0, 40).map((p) => (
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
                        <td className="py-1.5 pl-2 text-right font-semibold">
                          {p.status === 'PENDING' ? (
                            <span className="text-slate-600 dark:text-slate-400 font-sans">PENDING</span>
                          ) : p.recommendation === 'NO_TRADE' ? (
                            <span className="text-slate-600 dark:text-slate-400 font-sans">
                              {p.hit ? 'CF HIT' : 'CF MISS'}
                            </span>
                          ) : p.hit ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              +{(p.pnlUnits ?? 0).toFixed(2)}u
                            </span>
                          ) : (
                            <span className="text-red-700 dark:text-red-400">
                              {(p.pnlUnits ?? -1).toFixed(2)}u
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
