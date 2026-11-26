import { create } from 'zustand';
import {
  ALL_PREFERRED_SYMBOLS,
  DEFAULT_SYMBOL,
} from '../config/markets';
import { DerivConnectionService } from '../services/deriv/connection';
import { MarketTickBufferManager } from '../services/deriv/marketData';
import {
  generateSimulatedTicks,
  getSimulatedMarketCatalog,
  SimulationStreamRunner,
} from '../services/simulation/simulationEngine';
import type {
  ApiProtocolAdapter,
  ConnectionDiagnostics,
  FeedMode,
  MarketSymbol,
  SubscriptionRecord,
  TickRecord,
} from '../types/market';
import { useSettingsStore } from './useSettingsStore';

interface MarketState {
  feedMode: FeedMode;
  selectedSymbol: string;
  liveSymbols: MarketSymbol[];
  simSymbols: MarketSymbol[];
  liveTicksBySymbol: Record<string, TickRecord[]>;
  simTicksBySymbol: Record<string, TickRecord[]>;
  diagnostics: ConnectionDiagnostics;
  subscriptions: SubscriptionRecord[];
  scannerProtectedSymbols: string[];
  lastTickReceivedEpochMs: Record<string, number>;

  // Actions
  initializeLiveConnection: () => void;
  disconnectLiveConnection: () => void;
  switchProtocolAdapter: (adapter: ApiProtocolAdapter, appId?: string) => void;
  setFeedMode: (mode: FeedMode) => void;
  selectMarket: (symbol: string) => void;
  refreshActiveSymbols: () => void;
  setScannerProtectedSymbols: (symbols: string[]) => void;
  subscribeScannerSymbol: (symbol: string, historyCount?: number) => void;
  unsubscribeScannerSymbol: (symbol: string) => void;
  fetchLiveHistoryForBacktest: (
    symbol: string,
    count: number,
  ) => Promise<TickRecord[]>;
  seedSimulationHistory: (symbol: string, count?: number) => void;
  restartSimulationStream: () => void;
  clearActiveBuffer: () => void;
}

const simBufferManager = new MarketTickBufferManager();
const simRunner = new SimulationStreamRunner();

let connectionSingleton: DerivConnectionService | null = null;

function getOrCreateConnection(): DerivConnectionService {
  if (!connectionSingleton) {
    connectionSingleton = new DerivConnectionService({
      onDiagnosticsChange: (diagnostics) => {
        useMarketStore.setState({ diagnostics });
      },
      onSymbolsDiscovered: (symbols) => {
        const sorted = [...symbols].sort((a, b) => {
          if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
          if (a.market !== b.market) return a.market.localeCompare(b.market);
          return a.symbol.localeCompare(b.symbol);
        });
        useMarketStore.setState({ liveSymbols: sorted });
      },
      onTicksUpdated: (symbol, ticks) => {
        const lastTick = ticks[ticks.length - 1];
        useMarketStore.setState((state) => ({
          liveTicksBySymbol: {
            ...state.liveTicksBySymbol,
            [symbol]: [...ticks],
          },
          lastTickReceivedEpochMs: lastTick
            ? {
                ...state.lastTickReceivedEpochMs,
                [symbol]: lastTick.receivedAt,
              }
            : state.lastTickReceivedEpochMs,
        }));
      },
      onSubscriptionsChanged: (subscriptions) => {
        useMarketStore.setState({ subscriptions });
      },
    });
  }
  return connectionSingleton;
}

export const useMarketStore = create<MarketState>((set, get) => ({
  feedMode: 'LIVE',
  selectedSymbol: DEFAULT_SYMBOL,
  liveSymbols: [],
  simSymbols: getSimulatedMarketCatalog(),
  liveTicksBySymbol: {},
  simTicksBySymbol: {},
  diagnostics: getOrCreateConnection().getDiagnostics(),
  subscriptions: [],
  scannerProtectedSymbols: [],
  lastTickReceivedEpochMs: {},

  initializeLiveConnection: () => {
    const conn = getOrCreateConnection();
    const { adapter, legacyAppId, maxBufferSize } = useSettingsStore.getState();
    conn.getBufferManager().setMaxBufferSize(maxBufferSize);
    conn.configureProtocol(adapter, legacyAppId);
    conn.connect();
    const { selectedSymbol } = get();
    conn.subscribeMarket(selectedSymbol, 300);
  },

  disconnectLiveConnection: () => {
    getOrCreateConnection().disconnect();
  },

  switchProtocolAdapter: (adapter, appId) => {
    const conn = getOrCreateConnection();
    const wasConnected = conn.getDiagnostics().status !== 'DISCONNECTED';
    conn.configureProtocol(adapter, appId);
    if (wasConnected && get().feedMode === 'LIVE') {
      conn.connect();
      conn.subscribeMarket(get().selectedSymbol, 300);
    }
  },

  setFeedMode: (mode) => {
    const prevMode = get().feedMode;
    if (prevMode === mode) return;

    if (mode === 'SIMULATION') {
      // Keep live connection completely isolated; stop live or pause subscriptions
      getOrCreateConnection().disconnect();
      set({ feedMode: 'SIMULATION' });
      const { selectedSymbol, seedSimulationHistory, restartSimulationStream } = get();
      seedSimulationHistory(selectedSymbol, 300);
      restartSimulationStream();
    } else {
      simRunner.stopAll();
      set({ feedMode: 'LIVE' });
      get().initializeLiveConnection();
    }
  },

  selectMarket: (symbol) => {
    const { feedMode, selectedSymbol, scannerProtectedSymbols } = get();
    if (symbol === selectedSymbol) {
      if (feedMode === 'LIVE') {
        getOrCreateConnection().subscribeMarket(symbol, 300);
      }
      return;
    }

    set({ selectedSymbol: symbol });

    if (feedMode === 'LIVE') {
      const conn = getOrCreateConnection();
      const protectedSet = new Set(scannerProtectedSymbols);
      conn.switchPrimaryMarket(selectedSymbol, symbol, protectedSet, 300);
    } else {
      get().seedSimulationHistory(symbol, 300);
      get().restartSimulationStream();
    }
  },

  refreshActiveSymbols: () => {
    getOrCreateConnection().requestActiveSymbols();
  },

  setScannerProtectedSymbols: (symbols) => {
    set({ scannerProtectedSymbols: symbols });
  },

  subscribeScannerSymbol: (symbol, historyCount = 200) => {
    if (get().feedMode === 'LIVE') {
      getOrCreateConnection().subscribeMarket(symbol, historyCount);
    } else {
      get().seedSimulationHistory(symbol, historyCount);
    }
  },

  unsubscribeScannerSymbol: (symbol) => {
    const { selectedSymbol, feedMode } = get();
    if (symbol === selectedSymbol) return;
    if (feedMode === 'LIVE') {
      getOrCreateConnection().unsubscribeMarket(symbol);
    }
  },

  fetchLiveHistoryForBacktest: async (symbol, count) => {
    const { feedMode } = get();
    if (feedMode === 'SIMULATION') {
      const simConfig = useSettingsStore.getState().simulationConfig;
      return generateSimulatedTicks(symbol, count, simConfig);
    }
    const conn = getOrCreateConnection();
    return conn.fetchHistoricalTicks(symbol, count, 'latest');
  },

  seedSimulationHistory: (symbol, count = 300) => {
    const simConfig = useSettingsStore.getState().simulationConfig;
    const maxBuf = useSettingsStore.getState().maxBufferSize;
    simBufferManager.setMaxBufferSize(maxBuf);
    const existing = simBufferManager.getTicks(symbol);
    if (existing.length < count) {
      const generated = generateSimulatedTicks(symbol, count, simConfig);
      simBufferManager.replaceWithSnapshot(symbol, generated);
      const ticks = simBufferManager.getTicks(symbol);
      const last = ticks[ticks.length - 1];
      set((state) => ({
        simTicksBySymbol: {
          ...state.simTicksBySymbol,
          [symbol]: [...ticks],
        },
        lastTickReceivedEpochMs: last
          ? { ...state.lastTickReceivedEpochMs, [`SIM:${symbol}`]: last.receivedAt }
          : state.lastTickReceivedEpochMs,
      }));
    }
  },

  restartSimulationStream: () => {
    simRunner.stopAll();
    if (get().feedMode !== 'SIMULATION') return;
    const { selectedSymbol, scannerProtectedSymbols } = get();
    const simConfig = useSettingsStore.getState().simulationConfig;
    const symbolsToStream = Array.from(
      new Set([selectedSymbol, ...scannerProtectedSymbols]),
    );

    for (const sym of symbolsToStream) {
      simRunner.startStream(sym, simConfig, (tick) => {
        simBufferManager.ingestBatch(sym, [tick]);
        const updated = simBufferManager.getTicks(sym);
        set((state) => ({
          simTicksBySymbol: {
            ...state.simTicksBySymbol,
            [sym]: [...updated],
          },
          lastTickReceivedEpochMs: {
            ...state.lastTickReceivedEpochMs,
            [`SIM:${sym}`]: tick.receivedAt,
          },
        }));
      });
    }
  },

  clearActiveBuffer: () => {
    const { feedMode, selectedSymbol } = get();
    if (feedMode === 'LIVE') {
      getOrCreateConnection().getBufferManager().clearSymbol(selectedSymbol);
      set((state) => ({
        liveTicksBySymbol: { ...state.liveTicksBySymbol, [selectedSymbol]: [] },
      }));
    } else {
      simBufferManager.clearSymbol(selectedSymbol);
      set((state) => ({
        simTicksBySymbol: { ...state.simTicksBySymbol, [selectedSymbol]: [] },
      }));
    }
  },
}));

export function getPreferredFallbackList(): string[] {
  return [...ALL_PREFERRED_SYMBOLS];
}
