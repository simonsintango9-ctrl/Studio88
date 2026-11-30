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

  it('connects independent WebSockets for both Demo and Real accounts via useAccountStore', async () => {
    const { useAccountStore } = await import('../../src/stores/useAccountStore');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          token: 'signed-session-token',
          expiresAt: Date.now() + 60_000,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            { account_id: 'VRTC112233', account_type: 'demo', currency: 'USD', balance: 10000 },
            { account_id: 'CR445566', account_type: 'real', currency: 'USD', balance: 500 },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          url: 'wss://api.derivws.com/trading/v1/options/ws/demo?otp=demo_otp',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          url: 'wss://api.derivws.com/trading/v1/options/ws/real?otp=real_otp',
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const createdSockets: Array<{
      url: string;
      onopen: (() => void) | null;
      onmessage: ((ev: MessageEvent) => void) | null;
      send: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
    }> = [];

    class MockDualWebSocket {
      url: string;
      onopen: (() => void) | null = null;
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: ((ev: CloseEvent) => void) | null = null;
      readyState = 1;
      send = vi.fn();
      close = vi.fn();

      constructor(url: string) {
        this.url = url;
        createdSockets.push(this);
      }
    }
    vi.stubGlobal('WebSocket', MockDualWebSocket);

    await useAccountStore.getState().loadAccounts({ autoConnect: true });
    // Flush async connectCategorySocket promises
    await new Promise((r) => setTimeout(r, 20));

    expect(createdSockets.map((s) => s.url)).toEqual([
      'wss://api.derivws.com/trading/v1/options/ws/demo?otp=demo_otp',
      'wss://api.derivws.com/trading/v1/options/ws/real?otp=real_otp',
    ]);

    createdSockets[0].onopen?.();
    createdSockets[1].onopen?.();

    createdSockets[0].onmessage?.({
      data: JSON.stringify({
        msg_type: 'balance',
        balance: { balance: 9950.25, currency: 'USD', loginid: 'VRTC112233' },
      }),
    } as MessageEvent);

    createdSockets[1].onmessage?.({
      data: JSON.stringify({
        msg_type: 'balance',
        balance: { balance: 1264.35, currency: 'USD', loginid: 'CR445566' },
      }),
    } as MessageEvent);

    const state = useAccountStore.getState();
    expect(state.channels.demo.status).toBe('OPEN');
    expect(state.channels.demo.balance).toBe(9950.25);
    expect(state.channels.real.status).toBe('OPEN');
    expect(state.channels.real.balance).toBe(1264.35);

    state.disconnectCategorySocket('demo');
    state.disconnectCategorySocket('real');
  });
});
