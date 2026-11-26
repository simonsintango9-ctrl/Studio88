import type {
  ApiProtocolAdapter,
  MarketSymbol,
  TickRecord,
} from '../../types/market';

export type NormalizedIncomingMessage =
  | {
      type: 'active_symbols';
      reqId?: number;
      symbols: MarketSymbol[];
    }
  | {
      type: 'history';
      reqId?: number;
      symbol: string;
      subscriptionId?: string;
      ticks: TickRecord[];
    }
  | {
      type: 'tick';
      reqId?: number;
      subscriptionId?: string;
      tick: TickRecord;
    }
  | {
      type: 'forget';
      reqId?: number;
      forgotten: boolean;
      subscriptionId?: string;
    }
  | {
      type: 'forget_all';
      reqId?: number;
      forgottenIds: string[];
    }
  | {
      type: 'pong';
      reqId?: number;
    }
  | {
      type: 'error';
      reqId?: number;
      code: string;
      message: string;
    };

export interface DerivProtocolAdapter {
  readonly id: ApiProtocolAdapter;
  buildEndpointUrl(appId?: string): string;
  buildActiveSymbolsRequest(reqId: number): Record<string, unknown>;
  buildTickSubscribeRequest(
    symbol: string,
    reqId: number,
    historyCount?: number,
  ): Record<string, unknown>;
  buildTicksHistoryRequest(
    symbol: string,
    count: number,
    reqId: number,
    endEpoch?: number | 'latest',
  ): Record<string, unknown>;
  buildForgetRequest(subscriptionId: string, reqId: number): Record<string, unknown>;
  buildForgetAllRequest(streamType: 'ticks', reqId: number): Record<string, unknown>;
  buildPingRequest(reqId: number): Record<string, unknown>;
  parseMessage(
    rawJson: unknown,
    symbolPrecisionLookup: (symbol: string) => number | null,
  ): NormalizedIncomingMessage | null;
}
