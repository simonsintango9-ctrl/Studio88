import { create } from 'zustand';
import {
  DEFAULT_BUFFER_CONFIG,
  DEFAULT_SCANNER_CONFIG,
  DEFAULT_SIGNAL_THRESHOLDS,
  DEFAULT_SIGNAL_WEIGHTS,
} from '../config/defaults';
import { type AnalysisWindow } from '../config/markets';
import type { SimulationConfig } from '../services/simulation/simulationEngine';
import type { ApiProtocolAdapter } from '../types/market';
import type {
  Digit,
  SignalMode,
  SignalThresholds,
  SignalWeights,
} from '../types/quant';

export type ThemeMode = 'deep-space' | 'high-contrast';

export const THEME_STORAGE_KEY = 'deriv-quant-theme';

function readInitialThemeMode(): ThemeMode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'high-contrast' || saved === 'deep-space') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return 'deep-space';
}

function persistThemeMode(mode: ThemeMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
}

interface SettingsState {
  themeMode: ThemeMode;
  adapter: ApiProtocolAdapter;
  sampleWindow: AnalysisWindow;
  maxBufferSize: number;
  staleThresholdMs: number;
  signalMode: SignalMode;
  targetDigit: Digit | 'AUTO_BEST';
  weights: SignalWeights;
  thresholds: SignalThresholds;
  scannerAutoEnabled: boolean;
  scannerIntervalSec: number;
  simulationConfig: SimulationConfig;

  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setAdapter: (adapter: ApiProtocolAdapter) => void;
  setSampleWindow: (windowSize: AnalysisWindow) => void;
  setMaxBufferSize: (size: number) => void;
  setStaleThresholdMs: (ms: number) => void;
  setSignalMode: (mode: SignalMode) => void;
  setTargetDigit: (digit: Digit | 'AUTO_BEST') => void;
  updateWeights: (partial: Partial<SignalWeights>) => void;
  resetWeights: () => void;
  updateThresholds: (partial: Partial<SignalThresholds>) => void;
  setScannerAutoEnabled: (enabled: boolean) => void;
  setScannerIntervalSec: (sec: number) => void;
  updateSimulationConfig: (partial: Partial<SimulationConfig>) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  themeMode: readInitialThemeMode(),
  adapter: 'v1-public',
  sampleWindow: 200,
  maxBufferSize: DEFAULT_BUFFER_CONFIG.maxBufferSize,
  staleThresholdMs: DEFAULT_BUFFER_CONFIG.staleThresholdMs,
  signalMode: 'DIFFERS',
  targetDigit: 'AUTO_BEST',
  weights: { ...DEFAULT_SIGNAL_WEIGHTS },
  thresholds: { ...DEFAULT_SIGNAL_THRESHOLDS },
  scannerAutoEnabled: DEFAULT_SCANNER_CONFIG.autoScanEnabled,
  scannerIntervalSec: DEFAULT_SCANNER_CONFIG.intervalSeconds,
  simulationConfig: {
    regime: 'UNIFORM_RANDOM',
    biasedDigit: 7,
    biasStrength: 0.22,
    tickIntervalMs: 1000,
  },

  setThemeMode: (themeMode) => {
    persistThemeMode(themeMode);
    set({ themeMode });
  },
  toggleThemeMode: () =>
    set((s) => {
      const next: ThemeMode =
        s.themeMode === 'deep-space' ? 'high-contrast' : 'deep-space';
      persistThemeMode(next);
      return { themeMode: next };
    }),
  setAdapter: (adapter) => set({ adapter }),
  setSampleWindow: (sampleWindow) => set({ sampleWindow }),
  setMaxBufferSize: (maxBufferSize) => set({ maxBufferSize }),
  setStaleThresholdMs: (staleThresholdMs) => set({ staleThresholdMs }),
  setSignalMode: (signalMode) => set({ signalMode }),
  setTargetDigit: (targetDigit) => set({ targetDigit }),
  updateWeights: (partial) =>
    set((s) => ({ weights: { ...s.weights, ...partial } })),
  resetWeights: () => set({ weights: { ...DEFAULT_SIGNAL_WEIGHTS } }),
  updateThresholds: (partial) =>
    set((s) => ({ thresholds: { ...s.thresholds, ...partial } })),
  setScannerAutoEnabled: (scannerAutoEnabled) => set({ scannerAutoEnabled }),
  setScannerIntervalSec: (scannerIntervalSec) =>
    set({ scannerIntervalSec: Math.max(3, Math.min(120, scannerIntervalSec)) }),
  updateSimulationConfig: (partial) =>
    set((s) => ({ simulationConfig: { ...s.simulationConfig, ...partial } })),
}));
