import type { Digit } from './quant';

export type ConnectionStatus =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

export type ApiProtocolAdapter = 'v1-public' | 'v3-legacy';
export type FeedMode = 'LIVE' | 'SIMULATION';

export interface MarketSymbol {
  symbol: string;
  displayName: string;
  market: string;
  submarket: string;
  subgroup: string;
  symbolType: string;
  pipStep: number | null;
  decimalPlaces: number | null;
  precisionSource: 'pip_size_decimals' | 'pip_step' | 'unavailable';
  isTradingSuspended: boolean;
  exchangeIsOpen: boolean;
  isPreferred: boolean;
}

export interface TickRecord {
  id: string;
  symbol: string;
  epoch: number; // Unix seconds
  receivedAt: number; // Client ms
  rawQuote: string;
  numericQuote: number;
  ask?: number;
  bid?: number;
  decimalPlaces: number | null;
  lastDigit: Digit | null; // 0..9 or null if precision unavailable/invalid
  precisionStatus: 'EXACT' | 'FALLBACK_WARNING' | 'INVALID';
  precisionWarning?: string;
  source: FeedMode;
  isHistorical?: boolean;
}

export interface SubscriptionRecord {
  id: string;
  symbol: string;
  reqId: number;
  subscribedAt: number;
  lastTickAt: number | null;
  status: 'ACTIVE' | 'SUBSCRIBING' | 'CANCELLING' | 'CANCELLED' | 'ERROR';
}

export interface ConnectionErrorLog {
  id: string;
  timestamp: number;
  code: string;
  message: string;
  recoverable: boolean;
}

export interface ConnectionDiagnostics {
  status: ConnectionStatus;
  adapter: ApiProtocolAdapter;
  endpointUrl: string;
  connectedAt: number | null;
  lastMessageAt: number | null;
  lastHeartbeatAt: number | null;
  latencyMs: number | null;
  reconnectAttempt: number;
  messagesReceived: number;
  messagesRejected: number;
  duplicateTicksDropped: number;
  outOfOrderTicksHandled: number;
  invalidTicksRejected: number;
  activeSubscriptionCount: number;
  errors: ConnectionErrorLog[];
}
