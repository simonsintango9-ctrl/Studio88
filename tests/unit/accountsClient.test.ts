import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearInMemoryAppSession,
  connectDerivAccount,
  normalizeDerivAccountsResponse,
} from '../../src/services/deriv/accountsClient';

describe('Deriv Accounts Client & OTP WebSocket Subscription', () => {
  afterEach(() => {
    clearInMemoryAppSession();
    vi.unstubAllGlobals();
  });

  it('classifies Demo and Real accounts dynamically from Deriv response', () => {
    const accounts = normalizeDerivAccountsResponse({
      data: [
        {
          account_id: 'VRTC112233',
          account_type: 'demo',
          currency: 'USD',
          balance: 10000,
        },
        {
          account_id: 'CR445566',
          account_type: 'real',
          currency: 'USD',
          balance: 250.5,
        },
        {
          account_id: 'MF778899',
          is_virtual: false,
          currency: 'EUR',
        },
      ],
    });

    expect(accounts).toHaveLength(3);
    expect(accounts[0].category).toBe('demo');
    expect(accounts[1].category).toBe('real');
    expect(accounts[2].category).toBe('real');
  });

  it('requests OTP, opens WebSocket, subscribes to balance, and parses balance frames', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ token: 'signed-session-token', expiresAt: Date.now() + 60_000 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ url: 'wss://api.derivws.com/trading/v1/options/ws?otp=xyz' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const sentPayloads: string[] = [];
    let createdUrl = '';
    const socketInstance: {
      send: (data: string) => void;
      close: () => void;
      onopen: (() => void) | null;
      onmessage: ((ev: MessageEvent) => void) | null;
      onerror: (() => void) | null;
      onclose: ((ev: CloseEvent) => void) | null;
    } = {
      send: (data: string) => sentPayloads.push(data),
      close: vi.fn(),
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
    };

    class MockWebSocket {
      constructor(url: string) {
        createdUrl = url;
        return socketInstance as unknown as MockWebSocket;
      }
    }
    vi.stubGlobal('WebSocket', MockWebSocket);

    const onOpen = vi.fn();
    const onBalance = vi.fn();

    await connectDerivAccount('VRTC112233', { onOpen, onBalance });

    expect(createdUrl).toBe('wss://api.derivws.com/trading/v1/options/ws?otp=xyz');

    socketInstance.onopen?.();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(sentPayloads).toEqual([
      JSON.stringify({ balance: 1, subscribe: 1 }),
    ]);

    socketInstance.onmessage?.({
      data: JSON.stringify({
        msg_type: 'balance',
        balance: {
          balance: 1264.35,
          currency: 'USD',
          loginid: 'VRTC112233',
        },
      }),
    } as MessageEvent);

    expect(onBalance).toHaveBeenCalledWith(
      expect.objectContaining({
        balance: 1264.35,
        currency: 'USD',
        loginid: 'VRTC112233',
      }),
    );
  });
});
