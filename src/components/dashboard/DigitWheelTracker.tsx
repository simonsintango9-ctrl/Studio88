import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  Scale,
  Target,
  Zap,
} from 'lucide-react';
import {
  ANALYSIS_WINDOWS,
  PREFERRED_STANDARD_VOLATILITY,
  type AnalysisWindow,
} from '../../config/markets';
import type {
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

interface DigitWheelTrackerProps {
  symbol: string;
  marketMeta: MarketSymbol | null;
  latestTick: TickRecord | null;
  ticks: TickRecord[];
  sampleWindow: AnalysisWindow;
  onSelectWindow: (w: AnalysisWindow) => void;
  feedMode: FeedMode;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  onToggleConnection: () => void;
  onOpenMarketModal: () => void;
  onSelectMarket: (symbol: string) => void;
  activeStrategy: DashboardStrategyId;
  onSelectStrategy: (strategy: DashboardStrategyId) => void;
  targetDigit: Digit | 'AUTO_BEST';
  onSelectDigit: (digit: Digit | 'AUTO_BEST') => void;
  strategyResult: StrategySignalResult;
  frequency: FrequencyAnalysisResult;
  prediction: PredictionEngineOutput;
  entryWindowsCount: number;
  avgConfidencePct: number;
  onGenerateSignal: () => void;
}

const PRIMARY_MODES: Array<{
  id: 'MATCHES' | 'EVEN_ODD' | 'OVER_UNDER';
  label: string;
  icon: typeof Target;
}> = [
  { id: 'MATCHES', label: 'Matches', icon: Target },
  { id: 'EVEN_ODD', label: 'Even/Odd', icon: Scale },
  { id: 'OVER_UNDER', label: 'Over/Under', icon: ArrowUpDown },
];

export function DigitWheelTracker({
  symbol,
  marketMeta,
  latestTick,
  ticks,
  sampleWindow,
  onSelectWindow,
  feedMode,
  connectionStatus,
  connectionError,
  onToggleConnection,
  onOpenMarketModal,
  onSelectMarket,
  activeStrategy,
  onSelectStrategy,
  targetDigit,
  onSelectDigit,
  strategyResult,
  frequency,
  prediction,
  entryWindowsCount,
  avgConfidencePct,
  onGenerateSignal,
}: DigitWheelTrackerProps) {
  const cadenceSeconds = symbol.startsWith('1HZ') ? 1 : 2;
  const [nextTickSec, setNextTickSec] = useState<number>(cadenceSeconds);
  const [trackedFeedback, setTrackedFeedback] = useState(false);

  // Reset countdown cleanly whenever a new tick arrives
  useEffect(() => {
    setNextTickSec(cadenceSeconds);
  }, [latestTick?.id, cadenceSeconds]);

  // Smooth 1-second tick cadence countdown
  useEffect(() => {
    const id = setInterval(() => {
      setNextTickSec((prev) => (prev <= 1 ? cadenceSeconds : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [cadenceSeconds]);

  // Extract window digits (defaulting to sampleWindow, e.g. last 100 ticks)
  const wheelSummary = useMemo(() => {
    const validDigits: Digit[] = [];
    for (
      let i = ticks.length - 1;
      i >= 0 && validDigits.length < sampleWindow;
      i--
    ) {
      const t = ticks[i];
      if (t.lastDigit !== null && t.precisionStatus !== 'INVALID') {
        validDigits.push(t.lastDigit);
      }
    }
    validDigits.reverse();

    const counts = new Array<number>(10).fill(0);
    let evenCount = 0;
    let overCount = 0;
    for (const d of validDigits) {
      counts[d]++;
      if (d % 2 === 0) evenCount++;
      if (d > 4) overCount++;
    }

    const total = validDigits.length;
    const currentDigit =
      latestTick?.lastDigit !== null && latestTick?.lastDigit !== undefined
        ? latestTick.lastDigit
        : total > 0
          ? validDigits[total - 1]
          : null;

    let maxCount = -1;
    let minCount = Number.POSITIVE_INFINITY;
    let hottestDigit: Digit | null = null;
    let coldestDigit: Digit | null = null;

    if (total > 0) {
      for (const d of DIGITS) {
        if (counts[d] > maxCount) {
          maxCount = counts[d];
          hottestDigit = d;
        }
        if (counts[d] < minCount) {
          minCount = counts[d];
          coldestDigit = d;
        }
      }
    }

    const nodes = DIGITS.map((d) => {
      const count = counts[d];
      const pct = total > 0 ? (count / total) * 100 : 10;
      // Start digit 0 just past 12 o'clock (-78 deg) clockwise every 36 deg
      const angleRad = ((d * 36 - 78) * Math.PI) / 180;
      const radiusPct = 37.5;
      const xPct = 50 + radiusPct * Math.cos(angleRad);
      const yPct = 50 + radiusPct * Math.sin(angleRad);

      return {
        digit: d,
        count,
        pct,
        xPct,
        yPct,
        isCurrent: currentDigit === d,
        isHot: total > 0 && hottestDigit === d && maxCount > minCount,
        isCold: total > 0 && coldestDigit === d && maxCount > minCount,
      };
    });

    const evenPct = total > 0 ? (evenCount / total) * 100 : 50;
    const oddPct = 100 - evenPct;
    const overPct = total > 0 ? (overCount / total) * 100 : 50;
    const underPct = 100 - overPct;

    return {
      total,
      currentDigit,
      hottestDigit,
      coldestDigit,
      nodes,
      evenPct,
      oddPct,
      overPct,
      underPct,
    };
  }, [ticks, sampleWindow, latestTick?.lastDigit]);

  const isLive = feedMode === 'LIVE';
  const isConnected = connectionStatus === 'CONNECTED';
  const isConnecting =
    connectionStatus === 'CONNECTING' || connectionStatus === 'RECONNECTING';

  const feedLabel = !isLive
    ? 'Simulated'
    : isConnected
      ? 'Live'
      : isConnecting
        ? 'Connecting'
        : 'Offline';

  const feedTextClass = !isLive
    ? 'text-amber-700 dark:text-[#F5B841]'
    : isConnected
      ? 'text-emerald-700 dark:text-emerald-400'
      : isConnecting
        ? 'text-amber-700 dark:text-[#F5B841]'
        : 'text-red-700 dark:text-rose-400';

  const cleanMarketName = (marketMeta?.displayName ?? symbol)
    .replace(/\s*Index(\s*\[SIM\])?$/i, '')
    .trim();

  const displayedConfidence = Math.round(
    Math.max(0, Math.min(100, strategyResult.confidencePct || avgConfidencePct)),
  );

  const activePrimaryMode: 'MATCHES' | 'EVEN_ODD' | 'OVER_UNDER' =
    activeStrategy === 'EVEN_ODD'
      ? 'EVEN_ODD'
      : activeStrategy === 'OVER_UNDER'
        ? 'OVER_UNDER'
        : 'MATCHES';

  const handleTrack = () => {
    onGenerateSignal();
    setTrackedFeedback(true);
    setTimeout(() => setTrackedFeedback(false), 1400);
  };

  const rawQuote = latestTick?.rawQuote ?? '—';
  const hasQuote = rawQuote !== '—' && rawQuote.length > 0;
  const quotePrefix = hasQuote ? rawQuote.slice(0, -1) : '';
  const quoteLastChar = hasQuote ? rawQuote.slice(-1) : '—';

  return (
    <section
      aria-label="Live Digit Wheel Tracker"
      className="rounded-2xl border border-slate-300 dark:border-[#232733] bg-white dark:bg-[#11141B] p-4 sm:p-5 space-y-4"
    >
      {/* 1. Top Live Asset Status Strip (matching photo header row) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              !isLive
                ? 'bg-amber-500'
                : isConnected
                  ? 'bg-emerald-400'
                  : isConnecting
                    ? 'bg-amber-400'
                    : 'bg-rose-500'
            }`}
          />
          <button
            type="button"
            onClick={onOpenMarketModal}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-950 dark:text-slate-100 hover:text-amber-700 dark:hover:text-[#F5B841] transition-colors cursor-pointer truncate"
            title="Switch live Deriv market"
          >
            <span className="truncate">{cleanMarketName}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          </button>
          <span className="text-slate-400 dark:text-slate-600">·</span>
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 truncate">
            {isLive && !isConnected
              ? isConnecting
                ? 'Connecting WS'
                : 'Paused'
              : 'Analyzing'}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
          <span className="text-xs sm:text-sm font-bold text-amber-700 dark:text-[#F5B841]">
            {nextTickSec}s
          </span>
        </div>
      </div>

      {/* Quick Live Volatility Switcher (1-click switching without modal) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {PREFERRED_STANDARD_VOLATILITY.map((sym) => {
          const active = symbol === sym;
          return (
            <button
              key={sym}
              type="button"
              onClick={() => onSelectMarket(sym)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-amber-100 dark:bg-[#F5B841]/15 border-amber-600 dark:border-[#F5B841] text-amber-900 dark:text-[#F5B841]'
                  : 'bg-slate-100 dark:bg-[#171B24] border-slate-300 dark:border-[#252A38] text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
              }`}
            >
              {sym.replace('R_', 'Vol ')}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenMarketModal}
          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-[#171B24] border border-slate-300 dark:border-[#252A38] text-slate-700 dark:text-slate-300 hover:border-amber-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          All Markets…
        </button>
      </div>

      {/* 2. 3 Primary Mode Tabs: Matches | Even/Odd | Over/Under */}
      <div
        role="tablist"
        aria-label="Analysis mode selector"
        className="grid grid-cols-3 gap-2"
      >
        {PRIMARY_MODES.map((mode) => {
          const Icon = mode.icon;
          const active = activePrimaryMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectStrategy(mode.id)}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-amber-50 dark:bg-[#231D12] border-amber-600 dark:border-[#E5A93B] text-amber-900 dark:text-slate-100'
                  : 'bg-slate-100 dark:bg-[#161922] border-slate-300 dark:border-[#252A36] text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  active
                    ? 'text-amber-700 dark:text-[#F5B841]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <span>{mode.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. 3-Column KPI Strip: Entry windows | Avg confidence | Feed */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-300 dark:border-[#232733] bg-slate-50 dark:bg-[#151820] px-3 py-2.5">
          <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
            Entry windows
          </div>
          <div className="font-display text-sm sm:text-base font-bold text-emerald-700 dark:text-[#4ADE80] mt-0.5 font-mono tabular-nums truncate">
            {entryWindowsCount} active
          </div>
        </div>

        <div className="rounded-xl border border-slate-300 dark:border-[#232733] bg-slate-50 dark:bg-[#151820] px-3 py-2.5">
          <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
            Avg confidence
          </div>
          <div className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-slate-100 mt-0.5 font-mono tabular-nums">
            {avgConfidencePct}%
          </div>
        </div>

        <div className="rounded-xl border border-slate-300 dark:border-[#232733] bg-slate-50 dark:bg-[#151820] px-3 py-2.5">
          <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
            Feed
          </div>
          <div
            className={`font-display text-sm sm:text-base font-bold mt-0.5 truncate ${feedTextClass}`}
          >
            {feedLabel}
          </div>
        </div>
      </div>

      {/* Connection error fallback (only if public WS fails) */}
      {connectionError && isLive && (
        <div
          role="alert"
          className="rounded-lg border border-red-400 dark:border-rose-500/40 bg-red-50 dark:bg-rose-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs text-red-900 dark:text-rose-200"
        >
          <span className="truncate">{connectionError}</span>
          <button
            type="button"
            onClick={onToggleConnection}
            className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold text-[11px] shrink-0 cursor-pointer"
          >
            Reconnect
          </button>
        </div>
      )}

      {/* 4. Circular 10-Digit Wheel Card (Matching Centerpiece of Photo) */}
      <div className="rounded-2xl border border-slate-300 dark:border-[#232733] bg-slate-50 dark:bg-[#14171F] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-slate-100 truncate">
              {cleanMarketName}
            </h2>
            <span className="font-mono text-xs font-bold text-amber-700 dark:text-[#E5A93B] shrink-0">
              {symbol}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums mr-1">
              last {sampleWindow} ticks
            </span>
            <select
              aria-label="Wheel tick sample window"
              value={sampleWindow}
              onChange={(e) =>
                onSelectWindow(Number(e.target.value) as AnalysisWindow)
              }
              className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1B1F2A] border border-slate-300 dark:border-[#2A3040] text-[11px] font-mono text-slate-800 dark:text-slate-300 cursor-pointer"
            >
              {ANALYSIS_WINDOWS.map((w) => (
                <option key={w} value={w}>
                  {w}t
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Circular 0-9 Dial */}
        <div className="relative w-[290px] h-[290px] sm:w-[330px] sm:h-[330px] mx-auto select-none">
          {/* Subtle inner guide circle */}
          <div
            aria-hidden="true"
            className="absolute inset-[13%] rounded-full border border-dashed border-slate-300/80 dark:border-[#232733]"
          />

          {/* Center Readout inside the Ring */}
          <div className="absolute inset-[27%] rounded-full flex flex-col items-center justify-center text-center px-2 pointer-events-none">
            <div className="text-[10px] font-medium text-slate-600 dark:text-slate-400 uppercase tracking-wider">
              {activePrimaryMode === 'EVEN_ODD'
                ? 'Even / Odd'
                : activePrimaryMode === 'OVER_UNDER'
                  ? 'Over 4 / Under 5'
                  : 'Spot Quote'}
            </div>
            <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-slate-950 dark:text-slate-100 mt-0.5">
              {hasQuote ? (
                <>
                  <span>{quotePrefix}</span>
                  <span className="text-amber-700 dark:text-[#FACC15]">
                    {quoteLastChar}
                  </span>
                </>
              ) : (
                '—'
              )}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1">
              {activePrimaryMode === 'EVEN_ODD' ? (
                <span>
                  E {wheelSummary.evenPct.toFixed(0)}% · O{' '}
                  {wheelSummary.oddPct.toFixed(0)}%
                </span>
              ) : activePrimaryMode === 'OVER_UNDER' ? (
                <span>
                  O4 {wheelSummary.overPct.toFixed(0)}% · U5{' '}
                  {wheelSummary.underPct.toFixed(0)}%
                </span>
              ) : (
                <span>
                  {wheelSummary.total > 0
                    ? `${wheelSummary.total} ticks`
                    : 'Waiting…'}
                </span>
              )}
            </div>
          </div>

          {/* 10 Digit Nodes (0..9) */}
          {wheelSummary.nodes.map((node) => {
            const isSelectedTarget = targetDigit === node.digit;

            let ringClasses =
              'border-amber-600/80 dark:border-[#C59032] bg-white dark:bg-[#191C24] text-slate-950 dark:text-white';
            if (node.isCurrent) {
              ringClasses =
                'border-amber-500 dark:border-[#FACC15] bg-amber-100 dark:bg-[#2B2412] text-amber-950 dark:text-[#FEF08A] ring-4 ring-amber-400/35 dark:ring-[#FACC15]/30 shadow-[0_0_20px_rgba(250,204,21,0.35)]';
            } else if (node.isHot) {
              ringClasses =
                'border-rose-500 dark:border-[#FB7185] bg-rose-50 dark:bg-[#23151B] text-rose-950 dark:text-white shadow-[0_0_14px_rgba(251,113,133,0.28)]';
            } else if (node.isCold) {
              ringClasses =
                'border-emerald-600 dark:border-[#4ADE80] bg-emerald-50 dark:bg-[#13221A] text-emerald-950 dark:text-white shadow-[0_0_14px_rgba(74,222,128,0.25)]';
            }

            return (
              <div
                key={node.digit}
                style={{
                  left: `${node.xPct}%`,
                  top: `${node.yPct}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              >
                <button
                  type="button"
                  onClick={() =>
                    onSelectDigit(isSelectedTarget ? 'AUTO_BEST' : node.digit)
                  }
                  title={`Digit ${node.digit}: ${node.pct.toFixed(1)}% (${node.count}/${wheelSummary.total})`}
                  className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border-[3px] flex items-center justify-center font-display text-sm sm:text-base font-extrabold transition-transform duration-150 hover:scale-105 cursor-pointer ${ringClasses} ${
                    isSelectedTarget
                      ? 'outline-2 outline-offset-2 outline-sky-500 dark:outline-white'
                      : ''
                  }`}
                >
                  {node.digit}
                </button>
                <span className="mt-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300 leading-none">
                  {wheelSummary.total > 0 ? `${node.pct.toFixed(1)}%` : '—'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Footer Legend Strip (matching photo's Hottest / Coldest / Current legend) */}
        <div className="pt-2 border-t border-slate-200 dark:border-[#232733] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full bg-rose-500 dark:bg-[#FB7185]"
            />
            <span>Hottest: {wheelSummary.hottestDigit ?? '—'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-[#4ADE80]"
            />
            <span>Coldest: {wheelSummary.coldestDigit ?? '—'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-[#FACC15]"
            />
            <span>Current: {wheelSummary.currentDigit ?? '—'}</span>
          </span>
        </div>
      </div>

      {/* 5. Bottom Live Analyzing & Confidence Progress Panel (matching photo bottom) */}
      <div className="rounded-2xl border border-slate-300 dark:border-[#232733] bg-slate-50 dark:bg-[#14171F] p-4 flex flex-col items-center text-center space-y-2.5">
        <div className="flex items-center justify-center gap-2.5">
          <span
            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-mono font-bold tracking-wider uppercase ${
              isLive && isConnected
                ? 'border-emerald-600 dark:border-[#4ADE80] text-emerald-700 dark:text-[#4ADE80]'
                : 'border-amber-600 dark:border-[#F5B841] text-amber-800 dark:text-[#F5B841]'
            }`}
          >
            {isLive ? 'LIVE' : 'SIM'}
          </span>
          <span className="text-sm font-medium text-slate-900 dark:text-slate-200">
            {strategyResult.edgeTier === 'NO_TRADE'
              ? `Analyzing · ${strategyResult.advisoryLean}`
              : strategyResult.headline}
          </span>
        </div>

        {/* Gold horizontal confidence bar */}
        <div className="w-40 sm:w-48 h-1.5 rounded-full bg-slate-200 dark:bg-[#232733] overflow-hidden">
          <div
            className="h-full rounded-full bg-amber-500 dark:bg-[#F5B841] transition-all duration-200"
            style={{ width: `${Math.max(6, displayedConfidence)}%` }}
          />
        </div>

        <div className="font-display text-sm font-bold text-slate-950 dark:text-slate-100 tabular-nums">
          {displayedConfidence}% confidence
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
          <span>
            Next tick in{' '}
            <strong className="text-slate-950 dark:text-slate-100">
              {nextTickSec}
            </strong>
            s
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Top candidate:{' '}
            <strong className="text-amber-700 dark:text-[#F5B841]">
              Digit {prediction.topCandidate?.digit ?? frequency.digits.find((d) => d.classification === 'HOT')?.digit ?? wheelSummary.hottestDigit ?? '—'}
            </strong>
          </span>
          <button
            type="button"
            onClick={handleTrack}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 dark:bg-[#F5B841] text-white dark:text-[#080A0F] font-sans font-semibold text-[11px] hover:bg-amber-700 dark:hover:bg-[#E5A93B] transition-colors cursor-pointer"
          >
            <Zap className="w-3 h-3" />
            <span>{trackedFeedback ? 'Tracked' : 'Track Signal'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
