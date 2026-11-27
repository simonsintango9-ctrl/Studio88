import { AlertTriangle, ChevronDown, Database, Activity } from 'lucide-react';
import { ANALYSIS_WINDOWS, type AnalysisWindow } from '../../config/markets';
import type {
  FeedMode,
  MarketSymbol,
  SubscriptionRecord,
  TickRecord,
} from '../../types/market';
import type { Digit } from '../../types/quant';
import { formatAgeMs, formatTimeUtc } from '../../utils/formatters';

interface LivePriceHeroProps {
  symbol: string;
  marketMeta: MarketSymbol | null;
  latestTick: TickRecord | null;
  ticks: TickRecord[];
  sampleWindow: AnalysisWindow;
  onSelectWindow: (w: AnalysisWindow) => void;
  onOpenMarketModal: () => void;
  subscription: SubscriptionRecord | undefined;
  isStale: boolean;
  dataQualityRatio: number;
  precisionWarnings: string[];
  feedMode: FeedMode;
  maxBufferSize: number;
  connectionError?: string | null;
}

export function LivePriceHero({
  symbol,
  marketMeta,
  latestTick,
  ticks,
  sampleWindow,
  onSelectWindow,
  onOpenMarketModal,
  subscription,
  isStale,
  dataQualityRatio,
  precisionWarnings,
  feedMode,
  maxBufferSize,
  connectionError = null,
}: LivePriceHeroProps) {
  const recentDigits = ticks
    .slice(-36)
    .map((t) => ({ id: t.id, digit: t.lastDigit, epoch: t.epoch }));

  const priceStr = latestTick?.rawQuote ?? '—';
  const hasPrice = priceStr !== '—' && priceStr.length > 0;
  const pricePrefix = hasPrice ? priceStr.slice(0, -1) : '';
  const priceLastChar = hasPrice ? priceStr.slice(-1) : '—';

  const subStatusLabel =
    feedMode === 'SIMULATION'
      ? 'SIMULATED STREAM'
      : subscription?.status ?? 'UNSUBSCRIBED';

  const freshnessColor = !latestTick
    ? 'text-slate-600 dark:text-slate-400'
    : isStale
      ? 'text-red-700 dark:text-red-400'
      : 'text-emerald-700 dark:text-emerald-400';

  return (
    <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Market Identity & Selector */}
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenMarketModal}
              className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-700/80 hover:border-cyan-600 dark:hover:border-cyan-500/50 text-left transition-colors cursor-pointer"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-cyan-800 dark:text-cyan-300">
                    {symbol}
                  </span>
                  <span className="text-slate-400 dark:text-slate-600">/</span>
                  <span className="text-sm font-medium text-slate-950 dark:text-slate-100 truncate max-w-[220px] sm:max-w-[300px]">
                    {marketMeta?.displayName ?? symbol}
                  </span>
                </div>
              </div>
              <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
            </button>

            <span className="text-xs text-slate-600 dark:text-slate-400">
              {marketMeta?.market ?? 'synthetic_index'}
              {' · '}
              {marketMeta?.submarket || 'random_index'}
              {' · '}
              {latestTick?.decimalPlaces ?? marketMeta?.decimalPlaces ?? '?'} dp precision
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>
              Subscription:{' '}
              <span
                className={
                  subStatusLabel === 'ACTIVE'
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : subStatusLabel === 'SIMULATED STREAM'
                      ? 'text-amber-700 dark:text-amber-300 font-semibold'
                      : 'text-slate-800 dark:text-slate-300'
                }
              >
                {subStatusLabel}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Tick Time:{' '}
              <span className="text-slate-900 dark:text-slate-200">
                {latestTick ? formatTimeUtc(latestTick.epoch, false) : '—'}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Freshness:{' '}
              <span className={freshnessColor}>
                {latestTick
                  ? isStale
                    ? `STALE (${formatAgeMs(latestTick.receivedAt)})`
                    : `FRESH (${formatAgeMs(latestTick.receivedAt)})`
                  : 'NO DATA'}
              </span>
            </span>
          </div>
        </div>

        {/* Live Price, Number of Ticks & Last Digit Readout */}
        <div className="flex flex-wrap items-center gap-5 sm:gap-7 shrink-0">
          <div>
            <div className="text-xs text-slate-600 dark:text-slate-400 mb-0.5">
              Number of Ticks
            </div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100 leading-none">
              {Math.min(ticks.length, sampleWindow)}
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 ml-1">
                / {ticks.length}
              </span>
            </div>
          </div>

          <div className="h-12 w-px bg-slate-300 dark:bg-slate-800" aria-hidden="true" />

          <div>
            <div className="text-xs text-slate-600 dark:text-slate-400 mb-0.5">
              Live Spot Quote
            </div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">
              {hasPrice ? (
                <>
                  <span>{pricePrefix}</span>
                  <span className="text-cyan-700 dark:text-cyan-300 underline decoration-cyan-600/60 dark:decoration-cyan-500/60 underline-offset-4">
                    {priceLastChar}
                  </span>
                </>
              ) : (
                <span className="text-slate-500">—</span>
              )}
            </div>
          </div>

          <div className="h-12 w-px bg-slate-300 dark:bg-slate-800" aria-hidden="true" />

          <div className="flex items-center gap-3">
            <div>
              <div className="text-xs text-slate-600 dark:text-slate-400 mb-0.5">
                Last Digit
              </div>
              <div className="font-mono tabular-nums text-3xl sm:text-4xl font-bold text-cyan-800 dark:text-cyan-300 leading-none">
                {latestTick?.lastDigit !== null && latestTick?.lastDigit !== undefined
                  ? latestTick.lastDigit
                  : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Connection Error if any */}
      {connectionError && feedMode === 'LIVE' && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 px-3 py-2 rounded-md border border-red-400 dark:border-red-500/35 bg-red-100 dark:bg-red-500/10 text-xs text-red-900 dark:text-red-200"
        >
          <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Public Feed Error: </span>
            {connectionError}
          </div>
        </div>
      )}

      {/* Precision Warning if any */}
      {precisionWarnings.length > 0 && (
        <div className="mt-4 flex items-start gap-2 px-3 py-2 rounded-md border border-amber-500 dark:border-amber-500/30 bg-amber-100 dark:bg-amber-500/10 text-xs text-amber-950 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Data Quality Warning: </span>
            {precisionWarnings[0]}
          </div>
        </div>
      )}

      {/* Divider */}
      <div className="my-4 h-px bg-slate-200 dark:bg-slate-800/80" />

      {/* Bottom Strip: Buffer Status, Window Selector, & Live Digit Tape */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Sample Window Segmented Selector */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-slate-700 dark:text-slate-400 font-medium">
            Analysis Window
          </span>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            {ANALYSIS_WINDOWS.map((w) => {
              const active = sampleWindow === w;
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() => onSelectWindow(w)}
                  className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-cyan-700 text-white dark:bg-cyan-500/20 dark:text-cyan-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                  }`}
                >
                  {w}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 ml-1">
            <span className="inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-slate-500" />
              Buffer: <span className="text-slate-900 dark:text-slate-200 font-semibold">{ticks.length}</span>/{maxBufferSize}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-slate-500" />
              Precision Quality:{' '}
              <span
                className={
                  dataQualityRatio >= 0.95
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-amber-700 dark:text-amber-300 font-semibold'
                }
              >
                {ticks.length > 0 ? `${(dataQualityRatio * 100).toFixed(0)}%` : '—'}
              </span>
            </span>
          </div>
        </div>

        {/* Live Digit Tape (Most recent 36 digits, right-most is latest) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 xl:pb-0">
          <span className="text-xs text-slate-600 dark:text-slate-500 shrink-0 mr-1">
            Digit Tape:
          </span>
          {recentDigits.length === 0 ? (
            <span className="text-xs font-mono text-slate-600 dark:text-slate-500">
              Waiting for ticks…
            </span>
          ) : (
            <div className="flex items-center gap-1 font-mono tabular-nums">
              {recentDigits.map((item, idx) => {
                const isLatest = idx === recentDigits.length - 1;
                const d = item.digit as Digit | null;
                const isEven = d !== null && d % 2 === 0;
                return (
                  <span
                    key={`${item.id}-${idx}`}
                    className={`w-6 h-6 flex items-center justify-center text-xs rounded transition-colors shrink-0 ${
                      isLatest
                        ? 'bg-cyan-700 dark:bg-cyan-500 text-white dark:text-slate-950 font-bold ring-2 ring-cyan-500/40'
                        : isEven
                          ? 'bg-slate-100 dark:bg-[#080C16] text-emerald-800 dark:text-emerald-300 border border-slate-300 dark:border-slate-800 font-semibold'
                          : 'bg-slate-100 dark:bg-[#080C16] text-slate-900 dark:text-slate-300 border border-slate-300 dark:border-slate-800'
                    }`}
                    title={`Digit ${d ?? '?'} (epoch ${item.epoch})`}
                  >
                    {d ?? '?'}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
