export const DERIV_ENDPOINTS = {
  REST_BASE: 'https://api.derivws.com',
  WS_BASE: 'wss://api.derivws.com',
  PUBLIC_V1: 'wss://api.derivws.com/trading/v1/options/ws/public',
  REAL_WS_V1: 'wss://api.derivws.com/trading/v1/options/ws/real',
  DEMO_WS_V1: 'wss://api.derivws.com/trading/v1/options/ws/demo',
  LEGACY_V3_BASE: 'wss://ws.derivws.com/websockets/v3',
} as const;

export const DEFAULT_LEGACY_APP_ID = '3496';

export const PREFERRED_VOLATILITY_1S = [
  '1HZ10V',
  '1HZ25V',
  '1HZ50V',
  '1HZ75V',
  '1HZ100V',
] as const;

export const PREFERRED_STANDARD_VOLATILITY = [
  'R_10',
  'R_25',
  'R_50',
  'R_75',
  'R_100',
] as const;

export const ALL_PREFERRED_SYMBOLS = [
  ...PREFERRED_VOLATILITY_1S,
  ...PREFERRED_STANDARD_VOLATILITY,
] as const;

export const ANALYSIS_WINDOWS = [25, 50, 100, 200, 500, 1000] as const;
export type AnalysisWindow = (typeof ANALYSIS_WINDOWS)[number];

export const DEFAULT_SYMBOL = 'R_100';
