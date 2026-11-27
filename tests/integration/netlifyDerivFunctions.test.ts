import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import derivAccountsHandler from '../../netlify/functions/deriv-accounts.mjs';
import derivOtpHandler from '../../netlify/functions/deriv-otp.mjs';
import sessionHandler from '../../netlify/functions/session.mjs';

interface LegacyNetlifyResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
}

function asLegacyResponse(res: unknown): LegacyNetlifyResponse {
  return res as LegacyNetlifyResponse;
}

describe('Netlify Deriv Account & OTP Functions', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.DERIV_PAT = 'test-pat-secret';
    process.env.DERIV_APP_ID = '99999';
    process.env.APP_SESSION_SECRET = 'test-session-signing-secret-123456';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  async function issueTestSessionToken() {
    const res = asLegacyResponse(
      await sessionHandler({
        httpMethod: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          'x-requested-with': 'Studionn88',
        },
        body: '',
      }),
    );
    expect(res.statusCode).toBe(200);
    return JSON.parse(res.body).token as string;
  }

  it('rejects missing Deriv credentials and unauthorized sessions', async () => {
    const unauth = asLegacyResponse(
      await derivAccountsHandler({
        httpMethod: 'GET',
        headers: { host: 'localhost:3000' },
        body: '',
      }),
    );
    expect(unauth.statusCode).toBe(401);

    const token = await issueTestSessionToken();
    delete process.env.DERIV_PAT;
    const missingCreds = asLegacyResponse(
      await derivAccountsHandler({
        httpMethod: 'GET',
        headers: {
          host: 'localhost:3000',
          authorization: `Bearer ${token}`,
        },
        body: '',
      }),
    );
    expect(missingCreds.statusCode).toBe(500);
    expect(JSON.parse(missingCreds.body).error).toMatch(/not configured/i);
  });

  it('fetches dynamic accounts from Deriv and returns no-store JSON', async () => {
    const token = await issueTestSessionToken();
    const mockedPayload = {
      data: [
        { account_id: 'CR901234', account_type: 'real', currency: 'USD' },
        { account_id: 'VRTC551100', account_type: 'demo', currency: 'USD' },
      ],
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockedPayload,
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = asLegacyResponse(
      await derivAccountsHandler({
        httpMethod: 'GET',
        headers: {
          host: 'localhost:3000',
          authorization: `Bearer ${token}`,
        },
        body: '',
      }),
    );

    expect(res.statusCode).toBe(200);
    expect(res.headers?.['Cache-Control']).toBe('no-store');
    expect(JSON.parse(res.body)).toEqual(mockedPayload);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.derivws.com/trading/v1/options/accounts',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-pat-secret',
          'Deriv-App-ID': '99999',
        }),
      }),
    );
  });

  it('validates method, account ID, ownership, OTP URL domain, and returns one-time OTP URL', async () => {
    const token = await issueTestSessionToken();

    const wrongMethod = asLegacyResponse(
      await derivOtpHandler({
        httpMethod: 'GET',
        headers: {
          host: 'localhost:3000',
          authorization: `Bearer ${token}`,
        },
        body: '',
      }),
    );
    expect(wrongMethod.statusCode).toBe(405);

    const badId = asLegacyResponse(
      await derivOtpHandler({
        httpMethod: 'POST',
        headers: {
          host: 'localhost:3000',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ accountId: '../evil' }),
      }),
    );
    expect(badId.statusCode).toBe(400);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ account_id: 'VRTC551100', account_type: 'demo' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ account_id: 'VRTC551100', account_type: 'demo' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: { url: 'wss://api.derivws.com/trading/v1/options/ws?otp=abc123' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ account_id: 'VRTC551100', account_type: 'demo' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: { url: 'wss://untrusted.example.com/ws?otp=bad' },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    // Reject account not owned by connected user
    const unowned = asLegacyResponse(
      await derivOtpHandler({
        httpMethod: 'POST',
        headers: {
          host: 'localhost:3000',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ accountId: 'CR999999' }),
      }),
    );
    expect(unowned.statusCode).toBe(403);

    // Issue OTP for verified owned account
    const valid = asLegacyResponse(
      await derivOtpHandler({
        httpMethod: 'POST',
        headers: {
          host: 'localhost:3000',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ accountId: 'VRTC551100' }),
      }),
    );
    expect(valid.statusCode).toBe(200);
    expect(valid.headers?.['Cache-Control']).toBe('no-store');
    expect(JSON.parse(valid.body)).toEqual({
      url: 'wss://api.derivws.com/trading/v1/options/ws?otp=abc123',
    });

    // Reject unexpected WebSocket host returned upstream
    const badHost = asLegacyResponse(
      await derivOtpHandler({
        httpMethod: 'POST',
        headers: {
          host: 'localhost:3000',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ accountId: 'VRTC551100' }),
      }),
    );
    expect(badHost.statusCode).toBe(502);
  });
});
