import type { SignalWeights, SignalThresholds } from '../types/quant';

export const DEFAULT_SIGNAL_WEIGHTS: SignalWeights = {
  historicalFrequency: 0.20,
  markovTransition: 0.20,
  multiWindowConsistency: 0.15,
  sequentialPatterns: 0.10,
  statisticalReliability: 0.20,
  dataQualityStability: 0.15,
};

export const DEFAULT_SIGNAL_THRESHOLDS: SignalThresholds = {
  minSampleSize: 50,
  significanceAlpha: 0.05,
  sensitivity: 'balanced',
  requireMultiWindowConfirmation: true,
  minEvidenceScore: 55,
};

export const DEFAULT_SCANNER_CONFIG = {
  autoScanEnabled: false,
  intervalSeconds: 12,
  maxConcurrentSubscriptions: 6,
  historyBootstrapCount: 200,
};

export const DEFAULT_BUFFER_CONFIG = {
  maxBufferSize: 2000,
  staleThresholdMs: 15000,
  heartbeatIntervalMs: 25000,
  requestTimeoutMs: 12000,
  reconnectBaseDelayMs: 1000,
  reconnectMaxDelayMs: 30000,
};
