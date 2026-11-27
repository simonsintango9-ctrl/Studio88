import { useState } from 'react';
import {
  Activity,
  ArrowUpDown,
  BarChart2,
  ChevronDown,
  Cpu,
  Crosshair,
  Hash,
  ShieldAlert,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { ANALYSIS_WINDOWS, type AnalysisWindow } from '../../config/markets';
import type {
  AutoPatternSummaryItem,
  DashboardStrategyId,
  StrategySignalResult,
} from '../../engines/strategyDashboardEngine';
import type {
  ConnectionStatus,
  FeedMode,
  MarketSymbol,
  TickRecord,
} from '../../types/market';
import {
  DIGITS,
  type Digit,
  type FrequencyAnalysisResult,
  type PredictionEngineOutput,
} from '../../types/quant';
import { formatCI, formatPercent, formatTimeUtc } from '../../utils/formatters';

interface SignalCommandDeckProps {
  symbol: string;
  marketMeta: MarketSymbol | null;
  latestTick: TickRecord | null;
  tickCount: number;
  bufferedTickCount: number;
  sampleWindow: AnalysisWindow;
  onSelectWindow: (w: AnalysisWindow) => void;
  feedMode: FeedMode;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  latencyMs: number | null;
  reconnectAttempt: number;
  onToggleConnection: () => void;
  onOpenMarketModal: () => void;
  activeStrategy: DashboardStrategyId;
  onSelectStrategy: (strategy: DashboardStrategyId) => void;
  targetDigit: Digit | 'AUTO_BEST';
  onSelectDigit: (digit: Digit | 'AUTO_BEST') => void;
  autoPatterns: AutoPatternSummaryItem[];
  strategyResult: StrategySignalResult;
  frequency: FrequencyAnalysisResult;
  prediction: PredictionEngineOutput;
  onGenerateSignal: () => void;
}

const STRATEGY_ITEMS: Array<{
  id: DashboardStrategyId;
  label: string;
  icon: typeof Target;
}> = [
  { id: 'OVER_UNDER', label: 'Over/Under', icon: ArrowUpDown },
  { id: 'EVEN_ODD', label: 'Even/Odd', icon: Hash },
  { id: 'RISE_FALL', label: 'Rise/Fall', icon: TrendingUp },
  { id: 'MATCHES', label: 'Matches', icon: Target },
  { id: 'DIFFERS', label: 'Differs', icon: ShieldAlert },
  { id: 'HIGH_LOW', label: 'High/Low', icon: BarChart2 },
  { id: 'TOUCH_NO_TOUCH', label: 'Touch/No Touch', icon: Crosshair },
  { id: 'ASIAN_BARRIER', label: 'Asian/Barrier', icon: Activity },
];

export function SignalCommandDeck({
  symbol,
  marketMeta,
  latestTick,
  tickCount,
  bufferedTickCount,
  sampleWindow,
  onSelectWindow,
  feedMode,
  connectionStatus,
  connectionError,
  latencyMs,
  reconnectAttempt,
  onToggleConnection,
  onOpenMarketModal,
  activeStrategy,
  onSelectStrategy,
  targetDigit,
  onSelectDigit,
  autoPatterns,
  strategyResult,
  frequency,
  prediction,
  onGenerateSignal,
}: SignalCommandDeckProps) {
  const [lastTriggeredAt, setLastTriggeredAt] = useState<number | null>(null);

  const priceStr = latestTick?.rawQuote ?? '—';
  const hasPrice = priceStr !== '—' && priceStr.length > 0;
  const pricePrefix = hasPrice ? priceStr.slice(0, -1) : '';
  const priceLastChar = hasPrice ? priceStr.slice(-1) : '—';

  const isLive = feedMode === 'LIVE';
  const isConnected = connectionStatus === 'CONNECTED';
  const isConnecting =
    connectionStatus === 'CONNECTING' || connectionStatus === 'RECONNECTING';

  const connectionButtonLabel = !isLive
    ? 'SIMULATION MODE ACTIVE'
    : isConnected
      ? 'CONNECTED'
      : isConnecting
        ? `${connectionStatus}…`
        : 'DISCONNECTED — CONNECT';

  const connectionButtonTone = !isLive
    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
    : isConnected
      ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
      : isConnecting
        ? 'bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600 text-slate-950 dark:text-slate-100'
        : 'bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-200 border border-slate-400 dark:border-slate-700';

  const activeHighlightedDigit =
    targetDigit === 'AUTO_BEST'
      ? strategyResult.targetDigit ?? prediction.topCandidate?.digit ?? null
      : targetDigit;

  const handleGenerate = () => {
    setLastTriggeredAt(Date.now());
    onGenerateSignal();
  };

  return (
    <section
      aria-label="Signal Command Dashboard"
      className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0C1222] p-4 sm:p-5 space-y-4"
    >
      {/* 1. Market Selector & Live Price Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenMarketModal}
            className="w-full sm:w-auto max-w-full inline-flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-[#111A2E] border border-slate-300 dark:border-slate-700/80 hover:border-red-600 dark:hover:border-red-500/60 text-left transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-950 dark:text-slate-100 truncate">
                {marketMeta?.displayName ?? symbol}
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                {symbol} · {latestTick?.decimalPlaces ?? marketMeta?.decimalPlaces ?? '?'}dp
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
          </button>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[11px] font-medium tracking-wide text-slate-600 dark:text-slate-400">
            {isLive ? 'Live Market' : 'Simulated Feed'}
          </div>
          <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-red-700 dark:text-red-400 leading-tight">
            {hasPrice ? (
              <>
                <span>{pricePrefix}</span>
                <span className="text-red-800 dark:text-red-300 underline decoration-red-600/70 dark:decoration-red-500/70 underline-offset-4">
                  {priceLastChar}
                </span>
              </>
            ) : (
              <span className="text-slate-500">—</span>
            )}
          </div>
        </div>
      </div>

      {/* 2. Full-Width Connection Banner & Public Feed Status */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={onToggleConnection}
          disabled={!isLive}
          className={`w-full py-2.5 px-4 rounded-lg text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer disabled:cursor-default ${connectionButtonTone}`}
        >
          {connectionButtonLabel}
        </button>

        {connectionError && isLive ? (
          <div
            role="alert"
            className="text-[11px] text-red-900 dark:text-red-300 bg-red-100 dark:bg-red-500/10 border border-red-400 dark:border-red-500/30 rounded-md px-2.5 py-1.5"
          >
            {connectionError}
          </div>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 px-0.5 font-mono tabular-nums">
            <span>
              {!isLive
                ? 'Isolated synthetic stream active'
                : isConnected
                  ? 'Public v1 WS · No token or App ID required'
                  : isConnecting
                    ? `Connecting to public feed (attempt ${Math.max(1, reconnectAttempt)})…`
                    : 'Public feed paused — click banner to reconnect'}
            </span>
            {isLive && latencyMs !== null && (
              <span className="text-slate-800 dark:text-slate-300 font-semibold">
                {latencyMs} ms
              </span>
            )}
          </div>
        )}
      </div>

      {/* 2B. Number of Ticks Selector & Counter */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#111A2E]/70 border border-slate-300 dark:border-slate-800/80">
        <div className="text-xs font-mono tabular-nums">
          <span className="font-sans font-semibold text-slate-800 dark:text-slate-200">
            Number of Ticks:{' '}
          </span>
          <span className="font-bold text-cyan-800 dark:text-cyan-300">{tickCount}</span>
          <span className="text-slate-600 dark:text-slate-500">
            {' '}
            / {bufferedTickCount} buffered
          </span>
        </div>

        <div className="flex items-center gap-1 font-mono tabular-nums">
          {ANALYSIS_WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onSelectWindow(w)}
              className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer ${
                sampleWindow === w
                  ? 'bg-[#DC2626] text-white font-semibold'
                  : 'bg-white dark:bg-[#080C16] text-slate-700 dark:text-slate-400 border border-slate-300 dark:border-slate-800 hover:text-slate-950 dark:hover:text-slate-200'
              }`}
            >
              {w}t
            </button>
          ))}
        </div>
      </div>

      {/* 3. Auto Patterns Strip (4 columns) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-200">
            <Cpu className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
            <span>Auto Quant Patterns</span>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-500">
            {tickCount} ticks ({sampleWindow}t window)
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 pt-1 border-t border-slate-200 dark:border-slate-800/80">
          {autoPatterns.map((item) => {
            const targetStrategy: DashboardStrategyId = item.id;
            const isSelected = activeStrategy === targetStrategy;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectStrategy(targetStrategy)}
                className={`py-2 px-1.5 rounded-lg text-center transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-red-100 dark:bg-red-500/15 border border-red-600 dark:border-red-500/50'
                    : 'bg-slate-100 dark:bg-[#111A2E]/70 border border-slate-300 dark:border-slate-800/80 hover:border-slate-400 dark:hover:border-slate-700'
                }`}
              >
                <div className="text-[10px] font-medium text-slate-600 dark:text-slate-400 truncate">
                  {item.label}
                </div>
                <div className="font-display text-sm font-bold text-slate-950 dark:text-slate-100 mt-0.5 truncate">
                  {item.predictionLabel}
                </div>
                <div
                  className={`font-mono tabular-nums text-xs font-semibold mt-0.5 ${
                    item.hasEdge
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {item.sampleSize > 0
                    ? `${Math.round(item.probability * 100)}%`
                    : '—'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Strategy 2x4 Grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-200">
            Strategy
          </span>
          <span className="text-[11px] text-slate-600 dark:text-slate-400">
            Select quantitative model
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STRATEGY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeStrategy === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectStrategy(item.id)}
                className={`min-h-[58px] px-2 py-2.5 rounded-lg border flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#DC2626] border-red-600 dark:border-red-500 text-white font-semibold'
                    : 'bg-slate-100 dark:bg-[#111A2E] border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[11px] leading-tight whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Digits 0-9 Selector Row */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-200">
            Digits
          </span>
          <button
            type="button"
            onClick={() => onSelectDigit('AUTO_BEST')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
              targetDigit === 'AUTO_BEST'
                ? 'bg-red-100 dark:bg-red-500/20 text-red-800 dark:text-red-300 border border-red-500 dark:border-red-500/40 font-semibold'
                : 'bg-slate-100 dark:bg-[#111A2E] text-slate-700 dark:text-slate-400 border border-slate-300 dark:border-slate-800 hover:text-slate-950 dark:hover:text-slate-200'
            }`}
          >
            Auto Rank
          </button>
        </div>

        <div className="grid grid-cols-10 gap-1.5 font-mono tabular-nums">
          {DIGITS.map((d) => {
            const isExplicit = targetDigit === d;
            const isAutoHighlighted =
              targetDigit === 'AUTO_BEST' && activeHighlightedDigit === d;
            const empFreq = frequency.digits[d]?.frequency ?? 0.1;

            return (
              <button
                key={d}
                type="button"
                onClick={() => onSelectDigit(d)}
                title={`Digit ${d}: empirical ${(empFreq * 100).toFixed(1)}%`}
                className={`h-10 rounded-md text-xs font-bold flex flex-col items-center justify-center transition-colors cursor-pointer border ${
                  isExplicit
                    ? 'bg-[#DC2626] border-red-600 dark:border-red-500 text-white'
                    : isAutoHighlighted
                      ? 'bg-red-100 dark:bg-red-500/20 border-red-500 dark:border-red-500/60 text-red-800 dark:text-red-300'
                      : 'bg-slate-100 dark:bg-[#111A2E] border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-300 hover:border-slate-500 dark:hover:border-slate-600 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <span>{d}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6. Primary Generate Signal CTA */}
      <button
        type="button"
        onClick={handleGenerate}
        className="w-full py-3 px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white text-xs sm:text-sm font-bold tracking-wide uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <Zap className="w-4 h-4 shrink-0" />
        <span>Generate Signal</span>
      </button>

      {/* 7. Signal Result Panel */}
      <div className="rounded-lg border border-slate-300 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-[#090F1D]">
        {/* Red Result Header */}
        <div className="bg-[#DC2626] px-3.5 py-2 flex items-center justify-between gap-2 text-white">
          <span className="text-xs font-bold tracking-wide uppercase">
            Signal Result
          </span>
          <span className="text-[11px] font-mono tabular-nums opacity-95">
            {strategyResult.strategyLabel} · {strategyResult.sampleSize}t
          </span>
        </div>

        {/* Result Body */}
        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {strategyResult.statusLabel}
              </div>
              <div
                className={`font-display text-2xl sm:text-3xl font-bold tracking-tight mt-0.5 ${
                  strategyResult.edgeTier === 'NO_TRADE'
                    ? 'text-amber-700 dark:text-amber-300'
                    : strategyResult.isActionableSignal
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-950 dark:text-slate-100'
                }`}
              >
                {strategyResult.headline}
              </div>
              {strategyResult.edgeTier === 'NO_TRADE' && strategyResult.sampleSize > 0 && (
                <div className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-1">
                  Preliminary Lean: {strategyResult.advisoryLean}
                </div>
              )}
            </div>

            <div className="text-right font-mono tabular-nums shrink-0">
              <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">
                Est. Probability
              </div>
              <div className="text-lg font-bold text-slate-950 dark:text-slate-100">
                {formatPercent(strategyResult.estimatedProbability, 2)}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-500">
                Base {formatPercent(strategyResult.baselineProbability, 1)}
              </div>
            </div>
          </div>

          {/* Confidence Score & Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-600 dark:text-slate-400">
                Confidence Score (σ={(strategyResult.frequencyStdDev * 100).toFixed(2)}% · Entropy Wt {(strategyResult.entropyWeight * 100).toFixed(0)}%)
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-200">
                {strategyResult.confidenceScore.toFixed(1)}/100 ({Math.round(strategyResult.confidencePct)}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  strategyResult.edgeTier === 'NO_TRADE'
                    ? 'bg-amber-600 dark:bg-amber-500/80'
                    : strategyResult.isActionableSignal
                      ? 'bg-[#DC2626]'
                      : 'bg-cyan-700 dark:bg-cyan-500'
                }`}
                style={{
                  width: `${Math.min(100, Math.max(4, strategyResult.confidencePct))}%`,
                }}
              />
            </div>
          </div>

          {/* Transparent Statistical Footer */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-700 dark:text-slate-400 space-y-1">
            <div>{strategyResult.rationale}</div>
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-slate-600 dark:text-slate-500">
              <span>
                Ticks: {strategyResult.sampleSize} · 95% CI {formatCI(strategyResult.confidenceInterval)} · p=
                {strategyResult.pValue.toFixed(4)}
              </span>
              {lastTriggeredAt && (
                <span>
                  Updated {formatTimeUtc(Math.floor(lastTriggeredAt / 1000), false)}
                </span>
              )}
            </div>
            <div className="text-slate-700 dark:text-slate-400">
              {strategyResult.filterNote}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
