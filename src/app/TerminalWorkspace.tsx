import { useEffect, useMemo, useRef, useState } from 'react';
import { FlaskConical, Moon, Radio, Sun } from 'lucide-react';
import { HistoricalBacktestView } from '../components/backtest/HistoricalBacktestView';
import { DigitFrequencyChart } from '../components/charts/DigitFrequencyChart';
import { UncertaintyNotice } from '../components/common/UncertaintyNotice';
import { AccountConnectionBar } from '../components/dashboard/AccountConnectionBar';
import { AdvancedAnalysisModule } from '../components/dashboard/AdvancedAnalysisModule';
import { BestLiveMarketAnalyser } from '../components/dashboard/BestLiveMarketAnalyser';
import { LivePriceHero } from '../components/dashboard/LivePriceHero';
import { MarketSelectorModal } from '../components/dashboard/MarketSelectorModal';
import { SignalCommandDeck } from '../components/dashboard/SignalCommandDeck';
import { SettingsView } from '../components/diagnostics/SettingsView';
import { SystemDiagnosticsView } from '../components/diagnostics/SystemDiagnosticsView';
import { TopBar, type ActiveNavView } from '../components/layout/TopBar';
import { MultiMarketScanner } from '../components/scanner/MultiMarketScanner';
import {
  computeAutoPatternSummary,
  evaluateDashboardStrategy,
  type DashboardStrategyId,
} from '../engines/strategyDashboardEngine';
import { useQuantAnalysis } from '../hooks/useQuantAnalysis';
import { useAccountStore } from '../stores/useAccountStore';
import { useMarketStore } from '../stores/useMarketStore';
import { usePredictionStore } from '../stores/usePredictionStore';
import { useScannerStore } from '../stores/useScannerStore';
import { useSettingsStore } from '../stores/useSettingsStore';

export function TerminalWorkspace() {
  const [activeView, setActiveView] = useState<ActiveNavView>('terminal');
  const [marketModalOpen, setMarketModalOpen] = useState(false);

  const feedMode = useMarketStore((s) => s.feedMode);
  const diagnostics = useMarketStore((s) => s.diagnostics);
  const liveSymbols = useMarketStore((s) => s.liveSymbols);
  const simSymbols = useMarketStore((s) => s.simSymbols);
  const subscriptions = useMarketStore((s) => s.subscriptions);

  const initializeLiveConnection = useMarketStore((s) => s.initializeLiveConnection);
  const disconnectLiveConnection = useMarketStore((s) => s.disconnectLiveConnection);
  const setFeedMode = useMarketStore((s) => s.setFeedMode);
  const selectMarket = useMarketStore((s) => s.selectMarket);
  const refreshActiveSymbols = useMarketStore((s) => s.refreshActiveSymbols);

  const sampleWindow = useSettingsStore((s) => s.sampleWindow);
  const setSampleWindow = useSettingsStore((s) => s.setSampleWindow);
  const maxBufferSize = useSettingsStore((s) => s.maxBufferSize);
  const signalMode = useSettingsStore((s) => s.signalMode);
  const setSignalMode = useSettingsStore((s) => s.setSignalMode);
  const targetDigit = useSettingsStore((s) => s.targetDigit);
  const setTargetDigit = useSettingsStore((s) => s.setTargetDigit);
  const thresholds = useSettingsStore((s) => s.thresholds);
  const updateThresholds = useSettingsStore((s) => s.updateThresholds);
  const scannerAutoEnabled = useSettingsStore((s) => s.scannerAutoEnabled);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);

  const tickCountdown = useScannerStore((s) => s.tickCountdown);

  const [activeStrategy, setActiveStrategy] =
    useState<DashboardStrategyId>('MATCHES');

  const {
    selectedSymbol,
    activeMarketMeta,
    ticks,
    validDigits,
    latestTick,
    dataQualityRatio,
    precisionWarnings,
    isStale,
    frequency,
    markov,
    patterns,
    stats,
    signal,
    prediction,
  } = useQuantAnalysis();

  const autoPatterns = useMemo(
    () => computeAutoPatternSummary(ticks, frequency, patterns, prediction),
    [ticks, frequency, patterns, prediction],
  );

  const strategyResult = useMemo(
    () =>
      evaluateDashboardStrategy({
        strategy: activeStrategy,
        targetDigit,
        ticks,
        digits: validDigits,
        frequency,
        patterns,
        signal,
        prediction,
        minSampleSize: thresholds.minSampleSize,
        isStale,
      }),
    [
      activeStrategy,
      targetDigit,
      ticks,
      validDigits,
      frequency,
      patterns,
      signal,
      prediction,
      thresholds.minSampleSize,
      isStale,
    ],
  );

  const latestContextRef = useRef({ latestTick, prediction, feedMode });
  latestContextRef.current = { latestTick, prediction, feedMode };

  const latestTickId = latestTick?.id;

  // Settle pending predictions and optionally record next-tick prediction on every new tick
  useEffect(() => {
    const ctx = latestContextRef.current;
    if (!ctx.latestTick || !latestTickId) return;
    usePredictionStore
      .getState()
      .onTickReceived(ctx.latestTick, ctx.prediction, ctx.feedMode);
  }, [latestTickId]);

  // Establish initial live WebSocket connection and load Deriv accounts once on mount
  useEffect(() => {
    initializeLiveConnection();
    void useAccountStore.getState().loadAccounts({ autoConnect: true });
    return () => {
      disconnectLiveConnection();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Activate scanner streams automatically and run early scan for Best Live Market Analyser
  useEffect(() => {
    if (feedMode === 'SIMULATION' || diagnostics.status === 'CONNECTED') {
      useScannerStore.getState().activateScannerStreams();
      useScannerStore.getState().runScan();
      const warmupTimer = setTimeout(() => {
        useScannerStore.getState().runScan();
      }, 1500);
      return () => clearTimeout(warmupTimer);
    }
  }, [feedMode, diagnostics.status]);

  // Scanner 1s countdown loop (does not delay tick processing)
  useEffect(() => {
    if (!scannerAutoEnabled) return;
    const id = setInterval(() => {
      tickCountdown();
    }, 1000);
    return () => clearInterval(id);
  }, [scannerAutoEnabled, tickCountdown]);

  const connectionError =
    feedMode === 'LIVE' &&
    (diagnostics.status === 'ERROR' ||
      (diagnostics.status !== 'CONNECTED' && diagnostics.errors.length > 0))
      ? diagnostics.errors[0]?.message ??
        'Public WebSocket connection encountered an error.'
      : null;

  const handleToggleConnection = () => {
    if (feedMode !== 'LIVE') return;
    if (
      diagnostics.status === 'CONNECTED' ||
      diagnostics.status === 'CONNECTING' ||
      diagnostics.status === 'RECONNECTING'
    ) {
      disconnectLiveConnection();
    } else {
      initializeLiveConnection();
    }
  };

  const handleSelectStrategy = (strategy: DashboardStrategyId) => {
    setActiveStrategy(strategy);
    if (strategy === 'MATCHES') setSignalMode('MATCHES');
    else if (strategy === 'DIFFERS') setSignalMode('DIFFERS');
  };

  const handleGenerateCommandSignal = () => {
    if (latestTick && prediction.topCandidate) {
      usePredictionStore
        .getState()
        .recordPrediction(prediction, latestTick, feedMode);
    }
  };

  const activeSubscription = subscriptions.find((s) => s.symbol === selectedSymbol);
  const catalog = feedMode === 'LIVE' ? liveSymbols : simSymbols;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#060911] text-slate-950 dark:text-slate-100 flex flex-col transition-colors">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        connectionStatus={diagnostics.status}
        feedMode={feedMode}
        onToggleConnection={handleToggleConnection}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-6">
        {/* Workspace Feed Mode & Theme Bar (below header per Top Bar Contract) */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-slate-300 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex p-1 rounded-lg bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setFeedMode('LIVE')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  feedMode === 'LIVE'
                    ? 'bg-cyan-700 text-white dark:bg-cyan-500/20 dark:text-cyan-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                Live Public Market Data
              </button>
              <button
                type="button"
                onClick={() => setFeedMode('SIMULATION')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  feedMode === 'SIMULATION'
                    ? 'bg-amber-600 text-white dark:bg-amber-500/20 dark:text-amber-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                Simulation Mode
              </button>
            </div>

            {/* User-Controlled Theme Toggle: Deep Space vs High Contrast */}
            <div
              role="group"
              aria-label="Theme contrast mode"
              className="inline-flex p-1 rounded-lg bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-slate-800"
            >
              <button
                type="button"
                aria-pressed={themeMode === 'deep-space'}
                onClick={() => setThemeMode('deep-space')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  themeMode === 'deep-space'
                    ? 'bg-slate-900 text-slate-100 dark:bg-slate-800 dark:text-cyan-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Deep Space
              </button>
              <button
                type="button"
                aria-pressed={themeMode === 'high-contrast'}
                onClick={() => setThemeMode('high-contrast')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  themeMode === 'high-contrast'
                    ? 'bg-slate-950 text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                High Contrast
              </button>
            </div>

            <span className="text-xs text-slate-600 dark:text-slate-400 hidden 2xl:inline font-mono">
              {feedMode === 'LIVE'
                ? `${diagnostics.adapter} · ${diagnostics.endpointUrl}`
                : 'Isolated synthetic generator (not real Deriv ticks)'}
            </span>
          </div>

          <UncertaintyNotice compact />
        </div>

        {/* Explicit Simulation Banner */}
        {feedMode === 'SIMULATION' && (
          <div
            role="status"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 rounded-lg border border-amber-500 dark:border-amber-500/40 bg-amber-100 dark:bg-amber-500/10 text-xs text-amber-950 dark:text-amber-200"
          >
            <div>
              <strong className="font-semibold">SIMULATION MODE ACTIVE:</strong>{' '}
              Displaying synthetic test ticks generated locally. Switch to Live Public Market Data for real Deriv streams.
            </div>
            <button
              type="button"
              onClick={() => setFeedMode('LIVE')}
              className="px-3 py-1 rounded bg-amber-600 dark:bg-amber-400 text-white dark:text-slate-950 font-semibold hover:bg-amber-700 dark:hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              Switch to Live Feed
            </button>
          </div>
        )}

        {/* Active View Content */}
        {activeView === 'terminal' && (
          <div className="space-y-6">
            <AccountConnectionBar />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 5 Columns: Photo-Styled Signal Command Deck */}
              <div className="lg:col-span-5">
                <SignalCommandDeck
                  symbol={selectedSymbol}
                  marketMeta={activeMarketMeta}
                  latestTick={latestTick}
                  tickCount={validDigits.length}
                  bufferedTickCount={ticks.length}
                  sampleWindow={sampleWindow}
                  onSelectWindow={setSampleWindow}
                  feedMode={feedMode}
                  connectionStatus={diagnostics.status}
                  connectionError={connectionError}
                  latencyMs={diagnostics.latencyMs}
                  reconnectAttempt={diagnostics.reconnectAttempt}
                  onToggleConnection={handleToggleConnection}
                  onOpenMarketModal={() => setMarketModalOpen(true)}
                  activeStrategy={activeStrategy}
                  onSelectStrategy={handleSelectStrategy}
                  targetDigit={targetDigit}
                  onSelectDigit={setTargetDigit}
                  autoPatterns={autoPatterns}
                  strategyResult={strategyResult}
                  frequency={frequency}
                  prediction={prediction}
                  onGenerateSignal={handleGenerateCommandSignal}
                />
              </div>

              {/* Right 7 Columns: Live Digit Tape, Window Controls & 10-Digit Frequency */}
              <div className="lg:col-span-7 space-y-6">
                <LivePriceHero
                  symbol={selectedSymbol}
                  marketMeta={activeMarketMeta}
                  latestTick={latestTick}
                  ticks={ticks}
                  sampleWindow={sampleWindow}
                  onSelectWindow={setSampleWindow}
                  onOpenMarketModal={() => setMarketModalOpen(true)}
                  subscription={activeSubscription}
                  isStale={isStale}
                  dataQualityRatio={dataQualityRatio}
                  precisionWarnings={precisionWarnings}
                  feedMode={feedMode}
                  maxBufferSize={maxBufferSize}
                  connectionError={connectionError}
                />

                <DigitFrequencyChart frequency={frequency} />
              </div>
            </div>

            <BestLiveMarketAnalyser
              selectedSymbol={selectedSymbol}
              onSelectMarket={selectMarket}
              onOpenScannerTab={() => setActiveView('scanner')}
            />

            <AdvancedAnalysisModule
              symbol={selectedSymbol}
              feedMode={feedMode}
              diagnostics={diagnostics}
              ticks={ticks}
              latestTick={latestTick}
              sampleWindow={sampleWindow}
              onSelectWindow={setSampleWindow}
              maxBufferSize={maxBufferSize}
              dataQualityRatio={dataQualityRatio}
              frequency={frequency}
              markov={markov}
              patterns={patterns}
              stats={stats}
              signal={signal}
              prediction={prediction}
              signalMode={signalMode}
              onChangeSignalMode={setSignalMode}
              targetDigit={targetDigit}
              onChangeTargetDigit={setTargetDigit}
              sensitivity={thresholds.sensitivity}
              onChangeSensitivity={(sensitivity) =>
                updateThresholds({ sensitivity })
              }
              onOpenBacktesterTab={() => setActiveView('backtest')}
            />
          </div>
        )}

        {activeView === 'scanner' && (
          <MultiMarketScanner
            onInspectSymbol={() => {
              setActiveView('terminal');
            }}
          />
        )}

        {activeView === 'backtest' && <HistoricalBacktestView />}

        {activeView === 'diagnostics' && <SystemDiagnosticsView />}

        {activeView === 'settings' && <SettingsView />}
      </main>

      <footer className="border-t border-slate-300 dark:border-slate-900 py-5 px-4 sm:px-6 text-xs text-slate-600 dark:text-slate-500">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <span>
            Studionn88 — Digit Intelligence & Quantitative Research Terminal
          </span>
          <span>
            Public market-data research only · No account trading or guaranteed predictions
          </span>
        </div>
      </footer>

      <MarketSelectorModal
        isOpen={marketModalOpen}
        onClose={() => setMarketModalOpen(false)}
        symbols={catalog}
        selectedSymbol={selectedSymbol}
        onSelectSymbol={selectMarket}
        onRefreshSymbols={refreshActiveSymbols}
      />
    </div>
  );
}
