import { create } from 'zustand';
import { DEFAULT_SCANNER_CONFIG } from '../config/defaults';
import { ALL_PREFERRED_SYMBOLS } from '../config/markets';
import { analyzeDigitFrequencies } from '../engines/frequencyEngine';
import { generateAnalyticalSignal } from '../engines/signalEngine';
import type {
  Digit,
  ScannerMarketEntry,
  ScanSnapshot,
} from '../types/quant';
import { useMarketStore } from './useMarketStore';
import { useSettingsStore } from './useSettingsStore';

interface ScannerState {
  monitoredSymbols: string[];
  entries: ScannerMarketEntry[];
  history: ScanSnapshot[];
  lastScanAt: number | null;
  countdownSec: number;
  isScanning: boolean;
  autoSelectEnabled: boolean;

  setMonitoredSymbols: (symbols: string[]) => void;
  toggleMonitoredSymbol: (symbol: string) => void;
  setAutoSelectEnabled: (enabled: boolean) => void;
  selectBestScannedMarket: () => string | null;
  activateScannerStreams: () => void;
  deactivateScannerStreams: () => void;
  runScan: () => void;
  tickCountdown: () => void;
  resetCountdown: () => void;
}

const DEFAULT_MONITORED = ALL_PREFERRED_SYMBOLS.slice(0, 6);

export const useScannerStore = create<ScannerState>((set, get) => ({
  monitoredSymbols: [...DEFAULT_MONITORED],
  entries: [],
  history: [],
  lastScanAt: null,
  countdownSec: DEFAULT_SCANNER_CONFIG.intervalSeconds,
  isScanning: false,
  autoSelectEnabled: false,

  setMonitoredSymbols: (symbols) => {
    const capped = symbols.slice(0, DEFAULT_SCANNER_CONFIG.maxConcurrentSubscriptions);
    set({ monitoredSymbols: capped });
    useMarketStore.getState().setScannerProtectedSymbols(capped);
  },

  toggleMonitoredSymbol: (symbol) => {
    const current = get().monitoredSymbols;
    const marketStore = useMarketStore.getState();
    if (current.includes(symbol)) {
      const next = current.filter((s) => s !== symbol);
      set({ monitoredSymbols: next });
      marketStore.setScannerProtectedSymbols(next);
      marketStore.unsubscribeScannerSymbol(symbol);
    } else {
      if (current.length >= DEFAULT_SCANNER_CONFIG.maxConcurrentSubscriptions) {
        return; // Respect subscription concurrency cap
      }
      const next = [...current, symbol];
      set({ monitoredSymbols: next });
      marketStore.setScannerProtectedSymbols(next);
      marketStore.subscribeScannerSymbol(symbol, DEFAULT_SCANNER_CONFIG.historyBootstrapCount);
    }
  },

  setAutoSelectEnabled: (autoSelectEnabled) => set({ autoSelectEnabled }),

  selectBestScannedMarket: () => {
    get().activateScannerStreams();
    get().runScan();
    const { entries } = get();
    if (entries.length === 0) return null;
    const preferred =
      entries.find((e) => !e.isStale && e.hasSufficientData) ??
      entries.find((e) => !e.isStale) ??
      entries[0];
    if (!preferred) return null;
    const marketStore = useMarketStore.getState();
    if (marketStore.selectedSymbol !== preferred.symbol) {
      marketStore.selectMarket(preferred.symbol);
    }
    return preferred.symbol;
  },

  activateScannerStreams: () => {
    const { monitoredSymbols } = get();
    const marketStore = useMarketStore.getState();
    marketStore.setScannerProtectedSymbols(monitoredSymbols);
    for (const sym of monitoredSymbols) {
      marketStore.subscribeScannerSymbol(
        sym,
        DEFAULT_SCANNER_CONFIG.historyBootstrapCount,
      );
    }
    if (marketStore.feedMode === 'SIMULATION') {
      marketStore.restartSimulationStream();
    }
  },

  deactivateScannerStreams: () => {
    const { monitoredSymbols } = get();
    const marketStore = useMarketStore.getState();
    marketStore.setScannerProtectedSymbols([]);
    for (const sym of monitoredSymbols) {
      marketStore.unsubscribeScannerSymbol(sym);
    }
  },

  runScan: () => {
    set({ isScanning: true });
    const marketStore = useMarketStore.getState();
    const settings = useSettingsStore.getState();
    const { feedMode, liveSymbols, simSymbols, liveTicksBySymbol, simTicksBySymbol } =
      marketStore;

    const catalog = feedMode === 'LIVE' ? liveSymbols : simSymbols;
    const tickMap = feedMode === 'LIVE' ? liveTicksBySymbol : simTicksBySymbol;
    const now = Date.now();

    const entries: ScannerMarketEntry[] = get().monitoredSymbols.map((symbol) => {
      const meta = catalog.find((m) => m.symbol === symbol);
      const ticks = tickMap[symbol] ?? [];
      const validDigits: Digit[] = [];
      let exactCount = 0;

      for (const t of ticks) {
        if (t.lastDigit !== null && t.precisionStatus !== 'INVALID') {
          validDigits.push(t.lastDigit);
          exactCount++;
        }
      }

      const lastTick = ticks.length > 0 ? ticks[ticks.length - 1] : null;
      const lastTickAt = lastTick ? lastTick.receivedAt : null;
      const isStale =
        lastTickAt === null || now - lastTickAt > settings.staleThresholdMs;
      const hasSufficientData = validDigits.length >= settings.thresholds.minSampleSize;
      const qualityRatio = ticks.length > 0 ? exactCount / ticks.length : 0;

      const freq = analyzeDigitFrequencies(
        validDigits,
        symbol,
        settings.sampleWindow,
      );

      const matchesSig = generateAnalyticalSignal({
        symbol,
        digits: validDigits,
        windowSize: settings.sampleWindow,
        mode: 'MATCHES',
        targetDigit: 'AUTO_BEST',
        weights: settings.weights,
        thresholds: settings.thresholds,
        dataQualityRatio: qualityRatio,
        isStale,
        source: feedMode,
      });

      const differsSig = generateAnalyticalSignal({
        symbol,
        digits: validDigits,
        windowSize: settings.sampleWindow,
        mode: 'DIFFERS',
        targetDigit: 'AUTO_BEST',
        weights: settings.weights,
        thresholds: settings.thresholds,
        dataQualityRatio: qualityRatio,
        isStale,
        source: feedMode,
      });

      const bestMatchesCandidate = matchesSig.candidates[0] ?? null;
      const bestDiffersCandidate = differsSig.candidates[0] ?? null;

      const topSignal =
        matchesSig.hasSignal && differsSig.hasSignal
          ? matchesSig.analyticalScore >= differsSig.analyticalScore
            ? matchesSig
            : differsSig
          : matchesSig.hasSignal
            ? matchesSig
            : differsSig.hasSignal
              ? differsSig
              : null;

      // Detect short-term distribution shift: recent 50 ticks chi-square p < 0.05 vs longer window
      let distributionShiftDetected = false;
      if (validDigits.length >= 100) {
        const recentFreq = analyzeDigitFrequencies(
          validDigits.slice(-50),
          symbol,
          50,
        );
        if (recentFreq.chiSquarePValue < 0.05 && freq.chiSquarePValue >= 0.1) {
          distributionShiftDetected = true;
        }
      }

      const rankScore = topSignal
        ? topSignal.analyticalScore
        : Math.max(
            bestMatchesCandidate?.analyticalScore ?? 0,
            bestDiffersCandidate?.analyticalScore ?? 0,
          ) * (hasSufficientData && !isStale ? 0.9 : 0.4);

      let statusNote = 'Active';
      if (ticks.length === 0) statusNote = 'Awaiting ticks';
      else if (isStale) statusNote = 'Stale feed';
      else if (!hasSufficientData)
        statusNote = `Collecting (${validDigits.length}/${settings.thresholds.minSampleSize})`;
      else if (topSignal) statusNote = `${topSignal.mode} Digit ${topSignal.targetDigit}`;
      else statusNote = 'No statistical signal';

      return {
        symbol,
        displayName: meta?.displayName ?? symbol,
        sampleCount: validDigits.length,
        latestPrice: lastTick?.rawQuote ?? null,
        latestDigit: (lastTick?.lastDigit as Digit | null) ?? null,
        lastTickAt,
        isStale,
        hasSufficientData,
        chiSquarePValue: validDigits.length >= 50 ? freq.chiSquarePValue : null,
        normalizedEntropy: validDigits.length > 0 ? freq.normalizedEntropy : null,
        bestMatchesCandidate,
        bestDiffersCandidate,
        topSignal,
        distributionShiftDetected,
        rankScore: Number(rankScore.toFixed(1)),
        statusNote,
      };
    });

    entries.sort((a, b) => b.rankScore - a.rankScore);

    const activeSignals = entries.filter((e) => e.topSignal?.hasSignal);
    const snapshot: ScanSnapshot = {
      id: `scan-${now}`,
      timestamp: now,
      marketsScanned: entries.length,
      activeSignalsCount: activeSignals.length,
      topSymbol: entries[0]?.symbol ?? null,
      topScore: entries[0]?.rankScore ?? 0,
      source: feedMode,
    };

    set((state) => ({
      entries,
      lastScanAt: now,
      countdownSec: settings.scannerIntervalSec,
      isScanning: false,
      history: [snapshot, ...state.history].slice(0, 25),
    }));

    if (get().autoSelectEnabled && entries.length > 0) {
      const currentSym = marketStore.selectedSymbol;
      const currentEntry = entries.find((e) => e.symbol === currentSym);
      const best =
        entries.find((e) => !e.isStale && e.hasSufficientData) ?? entries[0];
      if (
        best &&
        best.symbol !== currentSym &&
        (!currentEntry ||
          currentEntry.isStale ||
          (best.topSignal?.hasSignal && !currentEntry.topSignal?.hasSignal) ||
          best.rankScore >= currentEntry.rankScore + 5)
      ) {
        marketStore.selectMarket(best.symbol);
      }
    }
  },

  tickCountdown: () => {
    const settings = useSettingsStore.getState();
    if (!settings.scannerAutoEnabled) return;
    const next = get().countdownSec - 1;
    if (next <= 0) {
      get().runScan();
    } else {
      set({ countdownSec: next });
    }
  },

  resetCountdown: () => {
    set({ countdownSec: useSettingsStore.getState().scannerIntervalSec });
  },
}));
