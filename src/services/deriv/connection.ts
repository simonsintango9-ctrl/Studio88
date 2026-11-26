import { DEFAULT_LEGACY_APP_ID } from '../../config/markets';
import type {
  ApiProtocolAdapter,
  ConnectionDiagnostics,
  ConnectionErrorLog,
  ConnectionStatus,
  MarketSymbol,
  SubscriptionRecord,
  TickRecord,
} from '../../types/market';
import { MarketTickBufferManager } from './marketData';
import { SubscriptionManager } from './subscriptions';
import type { DerivProtocolAdapter } from './types';
import { DerivV1PublicAdapter } from './v1Adapter';
import { DerivV3LegacyAdapter } from './v3Adapter';
import { ResilientWebSocketTransport } from './websocket';

export interface DerivConnectionEvents {
  onDiagnosticsChange: (diag: ConnectionDiagnostics) => void;
  onSymbolsDiscovered: (symbols: MarketSymbol[]) => void;
  onTicksUpdated: (symbol: string, ticks: TickRecord[]) => void;
  onSubscriptionsChanged: (subs: SubscriptionRecord[]) => void;
}

export class DerivConnectionService {
  private adapter: DerivProtocolAdapter = new DerivV1PublicAdapter();
  private appId: string = DEFAULT_LEGACY_APP_ID;
  private transport: ResilientWebSocketTransport;
  private subscriptions = new SubscriptionManager();
  private buffers = new MarketTickBufferManager();
  private symbolMap = new Map<string, MarketSymbol>();

  private diagnostics: ConnectionDiagnostics = {
    status: 'DISCONNECTED',
    adapter: 'v1-public',
    endpointUrl: this.adapter.buildEndpointUrl(),
    connectedAt: null,
    lastMessageAt: null,
    lastHeartbeatAt: null,
    latencyMs: null,
    reconnectAttempt: 0,
    messagesReceived: 0,
    messagesRejected: 0,
    duplicateTicksDropped: 0,
    outOfOrderTicksHandled: 0,
    invalidTicksRejected: 0,
    activeSubscriptionCount: 0,
    errors: [],
  };

  constructor(private readonly events: DerivConnectionEvents) {
    this.transport = new ResilientWebSocketTransport({
      onStatusChange: (status) => this.handleStatusChange(status),
      onMessage: (raw) => this.handleRawMessage(raw),
      onLatencyUpdate: (ms) => {
        this.diagnostics.latencyMs = ms;
        this.diagnostics.lastHeartbeatAt = Date.now();
        this.emitDiagnostics();
      },
      onError: (code, message, recoverable) =>
        this.recordError(code, message, recoverable),
    });
    this.transport.setPingBuilder((reqId) => this.adapter.buildPingRequest(reqId));
  }

  public getDiagnostics(): ConnectionDiagnostics {
    return { ...this.diagnostics, errors: [...this.diagnostics.errors] };
  }

  public getBufferManager(): MarketTickBufferManager {
    return this.buffers;
  }

  public configureProtocol(adapterType: ApiProtocolAdapter, appId?: string): void {
    const wasConnected =
      this.diagnostics.status === 'CONNECTED' ||
      this.diagnostics.status === 'CONNECTING' ||
      this.diagnostics.status === 'RECONNECTING';

    if (wasConnected) {
      this.disconnect();
    }

    this.adapter =
      adapterType === 'v3-legacy'
        ? new DerivV3LegacyAdapter()
        : new DerivV1PublicAdapter();
    this.appId = appId || DEFAULT_LEGACY_APP_ID;
    this.transport.setPingBuilder((reqId) => this.adapter.buildPingRequest(reqId));

    this.diagnostics.adapter = adapterType;
    this.diagnostics.endpointUrl = this.adapter.buildEndpointUrl(this.appId);
    this.emitDiagnostics();
  }

  public connect(): void {
    const url = this.adapter.buildEndpointUrl(this.appId);
    this.diagnostics.endpointUrl = url;
    this.transport.connect(url);
  }

  public disconnect(): void {
    if (this.diagnostics.status === 'CONNECTED') {
      const reqId = this.transport.nextReqId();
      this.transport.send(this.adapter.buildForgetAllRequest('ticks', reqId));
    }
    this.subscriptions.clearAll();
    this.transport.disconnect();
    this.diagnostics.activeSubscriptionCount = 0;
    this.events.onSubscriptionsChanged([]);
    this.emitDiagnostics();
  }

  public requestActiveSymbols(): void {
    if (this.diagnostics.status !== 'CONNECTED') return;
    const reqId = this.transport.nextReqId();
    this.transport.send(this.adapter.buildActiveSymbolsRequest(reqId));
  }

  public subscribeMarket(symbol: string, historyCount: number = 200): void {
    const shouldSend = this.subscriptions.registerDesired(symbol, historyCount);
    if (!shouldSend) return;
    if (this.diagnostics.status !== 'CONNECTED') return;

    const reqId = this.transport.nextReqId();
    this.subscriptions.markSubscribing(symbol, reqId);
    this.transport.send(
      this.adapter.buildTickSubscribeRequest(symbol, reqId, historyCount),
    );
    this.syncSubscriptions();
  }

  public unsubscribeMarket(symbol: string): void {
    const subId = this.subscriptions.removeDesired(symbol);
    if (subId && this.diagnostics.status === 'CONNECTED') {
      const reqId = this.transport.nextReqId();
      this.transport.send(this.adapter.buildForgetRequest(subId, reqId));
    }
    this.syncSubscriptions();
  }

  public switchPrimaryMarket(
    previousSymbol: string | null,
    nextSymbol: string,
    protectedSymbols: Set<string>,
    historyCount: number = 200,
  ): void {
    if (previousSymbol && previousSymbol !== nextSymbol && !protectedSymbols.has(previousSymbol)) {
      this.unsubscribeMarket(previousSymbol);
    }
    this.subscribeMarket(nextSymbol, historyCount);
  }

  public async fetchHistoricalTicks(
    symbol: string,
    count: number,
    endEpoch: number | 'latest' = 'latest',
  ): Promise<TickRecord[]> {
    if (this.diagnostics.status !== 'CONNECTED') {
      throw new Error('Cannot fetch historical ticks while WebSocket is disconnected.');
    }

    const raw = await this.transport.sendRequest((reqId) =>
      this.adapter.buildTicksHistoryRequest(symbol, count, reqId, endEpoch),
    );
    const normalized = this.adapter.parseMessage(raw, (sym) =>
      this.lookupSymbolPrecision(sym),
    );
    if (!normalized || normalized.type !== 'history') {
      throw new Error('Unexpected response format for ticks_history.');
    }
    return normalized.ticks;
  }

  private handleStatusChange(status: ConnectionStatus): void {
    this.diagnostics.status = status;
    this.diagnostics.reconnectAttempt = this.transport.getReconnectAttempt();

    if (status === 'CONNECTED') {
      this.diagnostics.connectedAt = Date.now();
      this.requestActiveSymbols();
      const toRecover = this.subscriptions.clearActiveRuntimeStateForReconnect();
      for (const item of toRecover) {
        this.subscribeMarket(item.symbol, item.historyCount);
      }
    }

    this.emitDiagnostics();
  }

  private handleRawMessage(raw: unknown): void {
    this.diagnostics.lastMessageAt = Date.now();
    this.diagnostics.messagesReceived += 1;

    const normalized = this.adapter.parseMessage(raw, (sym) =>
      this.lookupSymbolPrecision(sym),
    );

    if (!normalized) {
      this.diagnostics.messagesRejected += 1;
      this.emitDiagnostics();
      return;
    }

    switch (normalized.type) {
      case 'active_symbols': {
        this.symbolMap.clear();
        for (const s of normalized.symbols) {
          this.symbolMap.set(s.symbol, s);
        }
        this.events.onSymbolsDiscovered(normalized.symbols);
        break;
      }

      case 'history': {
        if (normalized.subscriptionId) {
          this.subscriptions.confirmSubscription(
            normalized.symbol,
            normalized.subscriptionId,
            normalized.reqId,
          );
          this.syncSubscriptions();
        }
        const ingest = this.buffers.ingestBatch(normalized.symbol, normalized.ticks);
        this.diagnostics.duplicateTicksDropped += ingest.duplicatesDropped;
        this.diagnostics.invalidTicksRejected += ingest.invalidRejected;
        this.diagnostics.outOfOrderTicksHandled += ingest.outOfOrderHandled;
        this.events.onTicksUpdated(
          normalized.symbol,
          this.buffers.getTicks(normalized.symbol),
        );
        break;
      }

      case 'tick': {
        const tick = normalized.tick;
        if (normalized.subscriptionId) {
          this.subscriptions.confirmSubscription(
            tick.symbol,
            normalized.subscriptionId,
            normalized.reqId,
          );
        }
        this.subscriptions.recordTickArrival(tick.symbol, normalized.subscriptionId);
        const ingest = this.buffers.ingestBatch(tick.symbol, [tick]);
        this.diagnostics.duplicateTicksDropped += ingest.duplicatesDropped;
        this.diagnostics.invalidTicksRejected += ingest.invalidRejected;
        this.diagnostics.outOfOrderTicksHandled += ingest.outOfOrderHandled;
        this.events.onTicksUpdated(tick.symbol, this.buffers.getTicks(tick.symbol));
        this.syncSubscriptions();
        break;
      }

      case 'error': {
        this.recordError(normalized.code, normalized.message, true);
        break;
      }

      case 'pong':
      case 'forget':
      case 'forget_all':
        break;
    }

    this.emitDiagnostics();
  }

  private lookupSymbolPrecision(symbol: string): number | null {
    return this.symbolMap.get(symbol)?.decimalPlaces ?? null;
  }

  private syncSubscriptions(): void {
    const active = this.subscriptions.getAllActive();
    this.diagnostics.activeSubscriptionCount = active.length;
    this.events.onSubscriptionsChanged(active);
  }

  private recordError(code: string, message: string, recoverable: boolean): void {
    const entry: ConnectionErrorLog = {
      id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      code,
      message,
      recoverable,
    };
    this.diagnostics.errors = [entry, ...this.diagnostics.errors].slice(0, 30);
    this.emitDiagnostics();
  }

  private emitDiagnostics(): void {
    this.events.onDiagnosticsChange(this.getDiagnostics());
  }
}
