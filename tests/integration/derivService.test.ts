import { describe, expect, it } from 'vitest';
import { MarketTickBufferManager } from '../../src/services/deriv/marketData';
import { SubscriptionManager } from '../../src/services/deriv/subscriptions';
import { DerivV1PublicAdapter } from '../../src/services/deriv/v1Adapter';
import { DerivV3LegacyAdapter } from '../../src/services/deriv/v3Adapter';
import type { TickRecord } from '../../src/types/market';

describe('Deriv Adapters, Subscription Lifecycle & Tick Buffer Integration', () => {
  it('parses official v1 public active_symbols, history, and tick messages with Zod', () => {
    const adapter = new DerivV1PublicAdapter();

    const activeSymsMsg = adapter.parseMessage(
      {
        msg_type: 'active_symbols',
        req_id: 1,
        active_symbols: [
          {
            underlying_symbol: '1HZ100V',
            underlying_symbol_name: 'Volatility 100 (1s) Index',
            market: 'synthetic_index',
            submarket: 'random_index',
            subgroup: 'synthetics',
            pip_size: 0.01,
            is_trading_suspended: 0,
            exchange_is_open: 1,
          },
        ],
      },
      () => null,
    );

    expect(activeSymsMsg?.type).toBe('active_symbols');
    if (activeSymsMsg?.type === 'active_symbols') {
      expect(activeSymsMsg.symbols[0].symbol).toBe('1HZ100V');
      expect(activeSymsMsg.symbols[0].decimalPlaces).toBe(2);
    }

    const tickMsg = adapter.parseMessage(
      {
        msg_type: 'tick',
        req_id: 2,
        subscription: { id: 'sub-abc' },
        tick: {
          symbol: 'R_100',
          quote: 428.5,
          epoch: 1795718962,
          pip_size: 2,
        },
      },
      () => 2,
    );

    expect(tickMsg?.type).toBe('tick');
    if (tickMsg?.type === 'tick') {
      expect(tickMsg.tick.rawQuote).toBe('428.50');
      expect(tickMsg.tick.lastDigit).toBe(0);
      expect(tickMsg.tick.precisionStatus).toBe('EXACT');
    }
  });

  it('keeps legacy v3 adapter strictly isolated from v1 format', () => {
    const v3 = new DerivV3LegacyAdapter();
    expect(v3.buildEndpointUrl('3496')).toBe(
      'wss://ws.derivws.com/websockets/v3?app_id=3496',
    );
    const parsed = v3.parseMessage(
      {
        msg_type: 'active_symbols',
        active_symbols: [
          {
            symbol: 'R_50',
            display_name: 'Volatility 50 Index',
            market: 'synthetic_index',
            pip: 0.0001,
          },
        ],
      },
      () => null,
    );
    expect(parsed?.type).toBe('active_symbols');
    if (parsed?.type === 'active_symbols') {
      expect(parsed.symbols[0].symbol).toBe('R_50');
      expect(parsed.symbols[0].decimalPlaces).toBe(4);
    }
  });

  it('rejects duplicate ticks, invalid ticks, and sorts out-of-order ticks', () => {
    const buffer = new MarketTickBufferManager();
    const base: TickRecord = {
      id: '1',
      symbol: 'R_100',
      epoch: 1002,
      receivedAt: 1002000,
      rawQuote: '428.50',
      numericQuote: 428.5,
      decimalPlaces: 2,
      lastDigit: 0,
      precisionStatus: 'EXACT',
      source: 'LIVE',
    };

    const dup: TickRecord = { ...base };
    const earlier: TickRecord = {
      ...base,
      id: '2',
      epoch: 1001,
      rawQuote: '428.43',
      numericQuote: 428.43,
      lastDigit: 3,
    };
    const invalid: TickRecord = {
      ...base,
      id: '3',
      epoch: 1003,
      lastDigit: null,
      precisionStatus: 'INVALID',
    };

    const res = buffer.ingestBatch('R_100', [base, dup, earlier, invalid]);
    expect(res.accepted).toBe(2);
    expect(res.duplicatesDropped).toBe(1);
    expect(res.outOfOrderHandled).toBe(1);
    expect(res.invalidRejected).toBe(1);

    const stored = buffer.getTicks('R_100');
    expect(stored.map((t) => t.epoch)).toEqual([1001, 1002]);
  });

  it('prevents duplicate subscriptions and recovers desired symbols on reconnect', () => {
    const subs = new SubscriptionManager();
    expect(subs.registerDesired('R_100', 200)).toBe(true);
    subs.markSubscribing('R_100', 10);
    subs.confirmSubscription('R_100', 'sub-100', 10);

    // Duplicate registration should return false
    expect(subs.registerDesired('R_100', 200)).toBe(false);

    // Reconnect recovery preserves desired list
    const recover = subs.clearActiveRuntimeStateForReconnect();
    expect(recover).toEqual([{ symbol: 'R_100', historyCount: 200 }]);

    // Market switch cleanup returns sub ID for forget()
    subs.markSubscribing('R_100', 11);
    subs.confirmSubscription('R_100', 'sub-101', 11);
    expect(subs.removeDesired('R_100')).toBe('sub-101');
  });
});
