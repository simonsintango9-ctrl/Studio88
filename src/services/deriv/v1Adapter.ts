import { ALL_PREFERRED_SYMBOLS, DERIV_ENDPOINTS } from '../../config/markets';
import {
  extractLastDigit,
  normalizeNumericToPlainString,
  pipStepToDecimalPlaces,
} from '../../engines/digitExtractor';
import type { MarketSymbol, TickRecord } from '../../types/market';
import {
  DerivErrorSchema,
  ForgetAllResponseSchema,
  ForgetResponseSchema,
  HistoryPayloadSchema,
  PingResponseSchema,
  TickPayloadSchema,
  V1ActiveSymbolsResponseSchema,
} from './schemas';
import type { DerivProtocolAdapter, NormalizedIncomingMessage } from './types';

const PREFERRED_SET = new Set<string>(ALL_PREFERRED_SYMBOLS);

/**
 * Adapter for the current official Deriv public options market-data endpoint:
 * wss://api.derivws.com/trading/v1/options/ws/public
 */
export class DerivV1PublicAdapter implements DerivProtocolAdapter {
  public readonly id = 'v1-public' as const;

  public buildEndpointUrl(): string {
    return DERIV_ENDPOINTS.PUBLIC_V1;
  }

  public buildActiveSymbolsRequest(reqId: number): Record<string, unknown> {
    return {
      active_symbols: 'brief',
      req_id: reqId,
    };
  }

  public buildTickSubscribeRequest(
    symbol: string,
    reqId: number,
    historyCount: number = 200,
  ): Record<string, unknown> {
    if (historyCount > 0) {
      return {
        ticks_history: symbol,
        end: 'latest',
        count: historyCount,
        style: 'ticks',
        subscribe: 1,
        req_id: reqId,
      };
    }
    return {
      ticks: symbol,
      subscribe: 1,
      req_id: reqId,
    };
  }

  public buildTicksHistoryRequest(
    symbol: string,
    count: number,
    reqId: number,
    endEpoch: number | 'latest' = 'latest',
  ): Record<string, unknown> {
    return {
      ticks_history: symbol,
      end: endEpoch === 'latest' ? 'latest' : String(endEpoch),
      count,
      style: 'ticks',
      req_id: reqId,
    };
  }

  public buildForgetRequest(subscriptionId: string, reqId: number): Record<string, unknown> {
    return {
      forget: subscriptionId,
      req_id: reqId,
    };
  }

  public buildForgetAllRequest(streamType: 'ticks', reqId: number): Record<string, unknown> {
    return {
      forget_all: streamType,
      req_id: reqId,
    };
  }

  public buildPingRequest(reqId: number): Record<string, unknown> {
    return {
      ping: 1,
      req_id: reqId,
    };
  }

  public parseMessage(
    rawJson: unknown,
    symbolPrecisionLookup: (symbol: string) => number | null,
  ): NormalizedIncomingMessage | null {
    if (!rawJson || typeof rawJson !== 'object') return null;
    const obj = rawJson as Record<string, unknown>;

    if ('error' in obj && obj.error) {
      const parsedErr = DerivErrorSchema.safeParse(obj);
      if (parsedErr.success) {
        return {
          type: 'error',
          reqId: parsedErr.data.req_id,
          code: parsedErr.data.error.code,
          message: parsedErr.data.error.message,
        };
      }
      return {
        type: 'error',
        code: 'MALFORMED_ERROR',
        message: 'Received malformed error response from Deriv v1 WebSocket.',
      };
    }

    switch (obj.msg_type) {
      case 'active_symbols': {
        const parsed = V1ActiveSymbolsResponseSchema.safeParse(obj);
        if (!parsed.success) return null;
        const symbols: MarketSymbol[] = parsed.data.active_symbols.map((s) => {
          const decimalPlaces = pipStepToDecimalPlaces(s.pip_size);
          return {
            symbol: s.underlying_symbol,
            displayName: s.underlying_symbol_name,
            market: s.market,
            submarket: s.submarket,
            subgroup: s.subgroup,
            symbolType: s.underlying_symbol_type ?? s.market,
            pipStep: s.pip_size ?? null,
            decimalPlaces,
            precisionSource: decimalPlaces !== null ? 'pip_step' : 'unavailable',
            isTradingSuspended: Boolean(s.is_trading_suspended),
            exchangeIsOpen: Boolean(s.exchange_is_open),
            isPreferred: PREFERRED_SET.has(s.underlying_symbol),
          };
        });
        return {
          type: 'active_symbols',
          reqId: parsed.data.req_id,
          symbols,
        };
      }

      case 'tick': {
        const parsed = TickPayloadSchema.safeParse(obj);
        if (!parsed.success) return null;
        const t = parsed.data.tick;
        const fallbackDecimals = symbolPrecisionLookup(t.symbol);
        const decimalPlaces = t.pip_size ?? fallbackDecimals;
        const isFallback = t.pip_size === undefined && fallbackDecimals !== null;

        const extraction = extractLastDigit(t.quote, decimalPlaces, {
          isFallbackPrecision: isFallback,
        });

        const numericQuote =
          typeof t.quote === 'number' ? t.quote : Number(t.quote);
        const rawQuote =
          extraction.formattedPrice ??
          (typeof t.quote === 'string'
            ? t.quote
            : normalizeNumericToPlainString(t.quote));

        const record: TickRecord = {
          id: `${t.symbol}-${t.epoch}-${rawQuote}`,
          symbol: t.symbol,
          epoch: t.epoch,
          receivedAt: Date.now(),
          rawQuote,
          numericQuote,
          ask: t.ask,
          bid: t.bid,
          decimalPlaces: extraction.decimalPlaces,
          lastDigit: extraction.lastDigit,
          precisionStatus: extraction.precisionStatus,
          precisionWarning: extraction.precisionWarning,
          source: 'LIVE',
        };

        return {
          type: 'tick',
          reqId: parsed.data.req_id,
          subscriptionId: parsed.data.subscription?.id ?? t.id,
          tick: record,
        };
      }

      case 'history': {
        const parsed = HistoryPayloadSchema.safeParse(obj);
        if (!parsed.success) return null;
        const symbol = parsed.data.echo_req?.ticks_history ?? '';
        if (!symbol) return null;

        const fallbackDecimals = symbolPrecisionLookup(symbol);
        const decimalPlaces = parsed.data.pip_size ?? fallbackDecimals;
        const isFallback =
          parsed.data.pip_size === undefined && fallbackDecimals !== null;

        const { prices, times } = parsed.data.history;
        const len = Math.min(prices.length, times.length);
        const ticks: TickRecord[] = [];
        const now = Date.now();

        for (let i = 0; i < len; i++) {
          const p = prices[i];
          const epoch = times[i];
          const extraction = extractLastDigit(p, decimalPlaces, {
            isFallbackPrecision: isFallback,
          });
          const rawQuote =
            extraction.formattedPrice ??
            (typeof p === 'string' ? p : normalizeNumericToPlainString(p));

          ticks.push({
            id: `${symbol}-${epoch}-${rawQuote}`,
            symbol,
            epoch,
            receivedAt: now,
            rawQuote,
            numericQuote: typeof p === 'number' ? p : Number(p),
            decimalPlaces: extraction.decimalPlaces,
            lastDigit: extraction.lastDigit,
            precisionStatus: extraction.precisionStatus,
            precisionWarning: extraction.precisionWarning,
            source: 'LIVE',
            isHistorical: true,
          });
        }

        return {
          type: 'history',
          reqId: parsed.data.req_id,
          symbol,
          subscriptionId: parsed.data.subscription?.id,
          ticks,
        };
      }

      case 'ping': {
        const parsed = PingResponseSchema.safeParse(obj);
        if (!parsed.success) return null;
        return { type: 'pong', reqId: parsed.data.req_id };
      }

      case 'forget': {
        const parsed = ForgetResponseSchema.safeParse(obj);
        if (!parsed.success) return null;
        return {
          type: 'forget',
          reqId: parsed.data.req_id,
          forgotten: Boolean(parsed.data.forget),
          subscriptionId: parsed.data.echo_req?.forget,
        };
      }

      case 'forget_all': {
        const parsed = ForgetAllResponseSchema.safeParse(obj);
        if (!parsed.success) return null;
        return {
          type: 'forget_all',
          reqId: parsed.data.req_id,
          forgottenIds: parsed.data.forget_all,
        };
      }

      default:
        return null;
    }
  }
}
