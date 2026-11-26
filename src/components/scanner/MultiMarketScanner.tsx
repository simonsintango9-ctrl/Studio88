import { useEffect } from 'react';
import { Play, Pause, RefreshCw, ArrowUpRight, AlertTriangle } from 'lucide-react';
import { ALL_PREFERRED_SYMBOLS } from '../../config/markets';
import { DEFAULT_SCANNER_CONFIG } from '../../config/defaults';
import { useMarketStore } from '../../stores/useMarketStore';
import { useScannerStore } from '../../stores/useScannerStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { formatAgeMs, formatTimeUtc } from '../../utils/formatters';
import { EmptyState } from '../common/EmptyState';

interface MultiMarketScannerProps {
  onInspectSymbol: (symbol: string) => void;
}

export function MultiMarketScanner({ onInspectSymbol }: MultiMarketScannerProps) {
  const feedMode = useMarketStore((s) => s.feedMode);
  const selectMarket = useMarketStore((s) => s.selectMarket);

  const autoEnabled = useSettingsStore((s) => s.scannerAutoEnabled);
  const intervalSec = useSettingsStore((s) => s.scannerIntervalSec);
  const setAutoEnabled = useSettingsStore((s) => s.setScannerAutoEnabled);
  const setIntervalSec = useSettingsStore((s) => s.setScannerIntervalSec);

  const {
    monitoredSymbols,
    entries,
    history,
    lastScanAt,
    countdownSec,
    isScanning,
    autoSelectEnabled,
    toggleMonitoredSymbol,
    setAutoSelectEnabled,
    selectBestScannedMarket,
    activateScannerStreams,
    runScan,
    resetCountdown,
  } = useScannerStore();

  useEffect(() => {
    activateScannerStreams();
    runScan();
  }, [feedMode, activateScannerStreams, runScan]);

  return (
    <div className="space-y-6">
      {/* Scanner Controls */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0D1322] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Multi-Market Digit Intelligence Scanner
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
              Monitoring {monitoredSymbols.length}/{DEFAULT_SCANNER_CONFIG.maxConcurrentSubscriptions} max streams · Source:{' '}
              {feedMode} · Last Scan: {lastScanAt ? formatTimeUtc(lastScanAt, true) : 'Never'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-300 bg-[#080C16] border border-slate-800 px-3 py-1.5 rounded-md font-mono tabular-nums">
              <span>Interval:</span>
              <input
                type="number"
                min={3}
                max={120}
                value={intervalSec}
                onChange={(e) => {
                  setIntervalSec(Number(e.target.value) || 12);
                  resetCountdown();
                }}
                className="w-12 bg-transparent text-cyan-300 focus:outline-none text-right"
              />
              <span>s</span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-400">
                Next: {autoEnabled ? `${countdownSec}s` : 'Paused'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setAutoEnabled(!autoEnabled)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                autoEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#080C16] border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {autoEnabled ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Auto-Scan On
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Enable Auto-Scan
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAutoSelectEnabled(!autoSelectEnabled)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                autoSelectEnabled
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#080C16] border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Auto-Select: {autoSelectEnabled ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => {
                const chosen = selectBestScannedMarket();
                if (chosen) onInspectSymbol(chosen);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              Select Top Market
            </button>

            <button
              type="button"
              onClick={() => {
                activateScannerStreams();
                runScan();
              }}
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              Scan Now
            </button>
          </div>
        </div>

        {/* Market Subscription Toggles */}
        <div className="pt-3 border-t border-slate-800/80">
          <div className="text-xs text-slate-400 mb-2">
            Active Scanner Subscriptions (max {DEFAULT_SCANNER_CONFIG.maxConcurrentSubscriptions} concurrent to respect API limits):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_PREFERRED_SYMBOLS.map((sym) => {
              const active = monitoredSymbols.includes(sym);
              const capped =
                !active &&
                monitoredSymbols.length >= DEFAULT_SCANNER_CONFIG.maxConcurrentSubscriptions;
              return (
                <button
                  key={sym}
                  type="button"
                  disabled={capped}
                  onClick={() => toggleMonitoredSymbol(sym)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 font-semibold'
                      : 'bg-[#080C16] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sym}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Market Ranking Table */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0D1322] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">
            Market Statistical Ranking
          </h3>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {entries.length} markets evaluated
          </span>
        </div>

        {entries.length === 0 ? (
          <EmptyState
            title="No Scan Results Yet"
            description="Select up to 6 markets above and click Scan Now to evaluate real-time digit distributions across multiple Deriv streams."
            actionLabel="Run Initial Scan"
            onAction={() => {
              activateScannerStreams();
              runScan();
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-800">
                  <th className="py-2.5 pr-3 font-sans font-medium">Market</th>
                  <th className="py-2.5 px-2 text-right font-sans font-medium">Samples</th>
                  <th className="py-2.5 px-2 text-right font-sans font-medium">Price / Digit</th>
                  <th className="py-2.5 px-2 text-right font-sans font-medium">Freshness</th>
                  <th className="py-2.5 px-2 text-right font-sans font-medium">Entropy</th>
                  <th className="py-2.5 px-2 text-right font-sans font-medium">Chi-Sq p</th>
                  <th className="py-2.5 px-2 text-right font-sans font-medium">Best Matches</th>
                  <th className="py-2.5 px-2 text-right font-sans font-medium">Best Differs</th>
                  <th className="py-2.5 px-2 text-right font-sans font-medium">Rank Score</th>
                  <th className="py-2.5 pl-2 text-right font-sans font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {entries.map((e) => (
                  <tr
                    key={e.symbol}
                    onClick={() => {
                      selectMarket(e.symbol);
                      onInspectSymbol(e.symbol);
                    }}
                    className="hover:bg-slate-800/35 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
                        <span>{e.symbol}</span>
                        <ArrowUpRight className="w-3 h-3 text-slate-500" />
                      </div>
                      <div className="text-[11px] font-sans text-slate-400 truncate max-w-[180px]">
                        {e.displayName}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-200">
                      {e.sampleCount}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <span className="text-slate-300">{e.latestPrice ?? '—'}</span>
                      <span className="ml-1.5 text-cyan-300 font-bold">
                        [{e.latestDigit ?? '—'}]
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right ${
                        e.isStale ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {e.lastTickAt ? (e.isStale ? 'STALE' : formatAgeMs(e.lastTickAt)) : 'NONE'}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">
                      {e.normalizedEntropy !== null
                        ? `${(e.normalizedEntropy * 100).toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">
                      {e.chiSquarePValue !== null ? e.chiSquarePValue.toFixed(3) : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">
                      {e.bestMatchesCandidate
                        ? `D${e.bestMatchesCandidate.digit} (${e.bestMatchesCandidate.analyticalScore.toFixed(0)})`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">
                      {e.bestDiffersCandidate
                        ? `D${e.bestDiffersCandidate.digit} (${e.bestDiffersCandidate.analyticalScore.toFixed(0)})`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-slate-100">
                      {e.rankScore.toFixed(1)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-sans">
                      <div className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                        {e.distributionShiftDetected && (
                          <AlertTriangle
                            className="w-3 h-3 text-amber-400"
                            aria-label="Short-term distribution shift detected"
                          />
                        )}
                        <span>{e.statusNote}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Scan History Log */}
      {history.length > 0 && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0D1322] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Scan History</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-800">
                  <th className="py-2 pr-3 font-sans font-medium">Timestamp</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Source</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Markets</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Active Signals</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Top Market</th>
                  <th className="py-2 pl-2 text-right font-sans font-medium">Top Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 text-slate-300">
                {history.slice(0, 10).map((h) => (
                  <tr key={h.id}>
                    <td className="py-1.5 pr-3">{formatTimeUtc(h.timestamp, true)}</td>
                    <td className="py-1.5 px-2 text-right">{h.source}</td>
                    <td className="py-1.5 px-2 text-right">{h.marketsScanned}</td>
                    <td className="py-1.5 px-2 text-right">{h.activeSignalsCount}</td>
                    <td className="py-1.5 px-2 text-right text-cyan-300">
                      {h.topSymbol ?? '—'}
                    </td>
                    <td className="py-1.5 pl-2 text-right">{h.topScore.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
