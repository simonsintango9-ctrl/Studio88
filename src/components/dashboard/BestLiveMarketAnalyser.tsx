import { ArrowUpRight, Award, RefreshCw, Sparkles } from 'lucide-react';
import { useMarketStore } from '../../stores/useMarketStore';
import { useScannerStore } from '../../stores/useScannerStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { formatAgeMs, formatTimeUtc } from '../../utils/formatters';

interface BestLiveMarketAnalyserProps {
  selectedSymbol: string;
  onSelectMarket: (symbol: string) => void;
  onOpenScannerTab: () => void;
}

export function BestLiveMarketAnalyser({
  selectedSymbol,
  onSelectMarket,
  onOpenScannerTab,
}: BestLiveMarketAnalyserProps) {
  const feedMode = useMarketStore((s) => s.feedMode);
  const scannerAutoEnabled = useSettingsStore((s) => s.scannerAutoEnabled);

  const entries = useScannerStore((s) => s.entries);
  const lastScanAt = useScannerStore((s) => s.lastScanAt);
  const countdownSec = useScannerStore((s) => s.countdownSec);
  const isScanning = useScannerStore((s) => s.isScanning);
  const autoSelectEnabled = useScannerStore((s) => s.autoSelectEnabled);
  const setAutoSelectEnabled = useScannerStore((s) => s.setAutoSelectEnabled);
  const activateScannerStreams = useScannerStore(
    (s) => s.activateScannerStreams,
  );
  const runScan = useScannerStore((s) => s.runScan);

  const bestMarket =
    entries.find((e) => !e.isStale && e.hasSufficientData) ??
    entries.find((e) => !e.isStale) ??
    entries[0] ??
    null;

  const handleAnalyseNow = () => {
    activateScannerStreams();
    runScan();
  };

  return (
    <section
      aria-label="Best AI Analyser of Live Market"
      className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-slate-100">
              Best AI Analyser of Live Market
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            Ranks active {feedMode === 'LIVE' ? 'live Deriv' : 'simulated'} markets by Confidence Score (recent digit frequency σ + low-entropy weight) and tick count ·{' '}
            {lastScanAt ? `Updated ${formatTimeUtc(lastScanAt, true)}` : 'Warming streams'}
            {scannerAutoEnabled ? ` · Next scan ${countdownSec}s` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoSelectEnabled(!autoSelectEnabled)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              autoSelectEnabled
                ? 'bg-emerald-100 border-emerald-500 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300 font-semibold'
                : 'bg-slate-100 dark:bg-[#080C16] border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            Auto-Switch Best: {autoSelectEnabled ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={handleAnalyseNow}
            disabled={isScanning}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>Analyse Live Markets</span>
          </button>

          <button
            type="button"
            onClick={onOpenScannerTab}
            className="px-3 py-1.5 rounded-md bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Full Scanner
          </button>
        </div>
      </div>

      {/* #1 Top Ranked Live Market Spotlight */}
      {!bestMarket ? (
        <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-700 dark:text-slate-300">
            Subscribing and collecting initial ticks across monitored live markets…
          </div>
          <button
            type="button"
            onClick={handleAnalyseNow}
            className="px-3 py-1.5 rounded-md bg-cyan-700 hover:bg-cyan-800 text-white dark:bg-cyan-500 dark:text-slate-950 text-xs font-semibold cursor-pointer self-start sm:self-auto"
          >
            Scan Streams Now
          </button>
        </div>
      ) : (
        <>
          <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 grid grid-cols-1 xl:grid-cols-12 gap-4 items-center">
            <div className="xl:col-span-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                #1 Best Live Market Opportunity
              </div>
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-bold text-slate-950 dark:text-slate-100">
                  {bestMarket.displayName}
                </span>
                <span className="font-mono text-xs font-semibold text-cyan-800 dark:text-cyan-300">
                  {bestMarket.symbol}
                </span>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-400">
                Quote: <strong className="text-slate-950 dark:text-slate-100">{bestMarket.latestPrice ?? '—'}</strong> · Last Digit:{' '}
                <strong className="text-red-700 dark:text-red-400">{bestMarket.latestDigit ?? '—'}</strong> ·{' '}
                {bestMarket.lastTickAt
                  ? bestMarket.isStale
                    ? 'STALE'
                    : formatAgeMs(bestMarket.lastTickAt)
                  : 'Waiting'}
              </div>
            </div>

            <div className="xl:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
              <div>
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">
                  Number of Ticks
                </div>
                <div className="text-base font-bold text-slate-950 dark:text-slate-100 mt-0.5">
                  {bestMarket.sampleCount}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  {bestMarket.hasSufficientData ? 'Sufficient' : 'Warming up'}
                </div>
              </div>

              <div>
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">
                  Confidence Score
                </div>
                <div
                  className={`text-base font-bold mt-0.5 ${
                    bestMarket.confidenceScore >= 55
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : bestMarket.confidenceScore >= 35
                        ? 'text-cyan-800 dark:text-cyan-300'
                        : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {bestMarket.confidenceScore.toFixed(1)}/100
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  {bestMarket.isLowEdgeRegime ? 'Low-Edge Guard' : 'Active Skew'}
                </div>
              </div>

              <div>
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">
                  Freq StdDev / Entropy
                </div>
                <div className="text-sm font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
                  {bestMarket.frequencyStdDev !== null
                    ? `σ ${(bestMarket.frequencyStdDev * 100).toFixed(2)}%`
                    : '—'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500">
                  H:{' '}
                  {bestMarket.normalizedEntropy !== null
                    ? `${(bestMarket.normalizedEntropy * 100).toFixed(1)}%`
                    : '—'}{' '}
                  · Wt:{' '}
                  {bestMarket.entropyWeight !== null
                    ? `${(bestMarket.entropyWeight * 100).toFixed(0)}%`
                    : '—'}
                </div>
              </div>

              <div>
                <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">
                  Best AI Signal
                </div>
                <div className="text-sm font-bold text-red-700 dark:text-red-400 mt-0.5 truncate">
                  {bestMarket.recommendedAction}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-500 truncate">
                  {bestMarket.bestStrategyLabel}
                </div>
              </div>
            </div>

            <div className="xl:col-span-2 flex xl:justify-end">
              <button
                type="button"
                onClick={() => onSelectMarket(bestMarket.symbol)}
                disabled={selectedSymbol === bestMarket.symbol}
                className={`w-full xl:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selectedSymbol === bestMarket.symbol
                    ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300 border border-emerald-500/50 cursor-default'
                    : 'bg-cyan-700 hover:bg-cyan-800 text-white dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {selectedSymbol === bestMarket.symbol
                    ? 'Active in Deck'
                    : `Load ${bestMarket.symbol}`}
                </span>
              </button>
            </div>
          </div>

          {/* Ranked Monitored Markets Comparison Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
              <thead>
                <tr className="text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
                  <th className="py-2 pr-3 font-sans font-medium">Rank / Market</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Number of Ticks</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Spot / Digit</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Freq StdDev (σ)</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Entropy (Wt)</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Confidence Score</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Best Signal</th>
                  <th className="py-2 pl-2 text-right font-sans font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                {entries.map((entry, idx) => {
                  const isActive = entry.symbol === selectedSymbol;
                  return (
                    <tr
                      key={entry.symbol}
                      className={`transition-colors ${
                        isActive
                          ? 'bg-cyan-50/70 dark:bg-cyan-500/10'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500 dark:text-slate-500">#{idx + 1}</span>
                          <span className="font-semibold text-cyan-800 dark:text-cyan-300">
                            {entry.symbol}
                          </span>
                          <span className="font-sans text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                            {entry.displayName}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-semibold text-slate-950 dark:text-slate-100">
                        {entry.sampleCount}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                        {entry.latestPrice ?? '—'}{' '}
                        <span className="text-red-700 dark:text-red-400 font-bold">
                          [{entry.latestDigit ?? '—'}]
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                        {entry.frequencyStdDev !== null
                          ? `${(entry.frequencyStdDev * 100).toFixed(2)}%`
                          : '—'}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-400">
                        {entry.normalizedEntropy !== null
                          ? `${(entry.normalizedEntropy * 100).toFixed(1)}%`
                          : '—'}{' '}
                        ({entry.entropyWeight !== null
                          ? `${(entry.entropyWeight * 100).toFixed(0)}%`
                          : '—'})
                      </td>
                      <td
                        className={`py-2 px-2 text-right font-bold ${
                          entry.confidenceScore >= 55
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : entry.confidenceScore >= 35
                              ? 'text-cyan-800 dark:text-cyan-300'
                              : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {entry.confidenceScore.toFixed(1)}/100
                      </td>
                      <td className="py-2 px-2 text-right font-semibold text-slate-950 dark:text-slate-100">
                        {entry.recommendedAction}
                      </td>
                      <td className="py-2 pl-2 text-right font-sans">
                        <button
                          type="button"
                          onClick={() => onSelectMarket(entry.symbol)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-300'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700'
                          }`}
                        >
                          <span>{isActive ? 'Selected' : 'Analyze'}</span>
                          {!isActive && <ArrowUpRight className="w-3 h-3" />}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
