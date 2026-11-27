export type DerivAccountCategory = 'demo' | 'real';

export interface DerivAccountSummary {
  accountId: string;
  accountType: string;
  category: DerivAccountCategory;
  currency: string;
  balance: string | null;
  status: string | null;
  raw: Record<string, unknown>;
}

export interface DerivOtpResult {
  url: string;
  expiresAt: number;
  singleUse: true;
}

export interface DerivBalanceUpdate {
  balance: number;
  currency: string;
  loginid: string;
  raw: Record<string, unknown>;
}

export interface ConnectDerivAccountCallbacks {
  onOpen?: () => void;
  onBalance?: (update: DerivBalanceUpdate) => void;
  onMessage?: (data: Record<string, unknown>) => void;
  onApiError?: (message: string) => void;
  onClose?: (code: number) => void;
  onError?: () => void;
}

export class DerivApiClientError extends Error {
  readonly code?: string;
  readonly status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'DerivApiClientError';
    this.status = status;
    this.code = code;
  }
}

// Held strictly in JS memory (never written to localStorage or sessionStorage).
let memorySessionToken: string | null = null;
let memorySessionExpiresAt = 0;

export function clearInMemoryAppSession(): void {
  memorySessionToken = null;
  memorySessionExpiresAt = 0;
}

async function ensureAppSessionToken(): Promise<string> {
  if (memorySessionToken && Date.now() < memorySessionExpiresAt - 30_000) {
    return memorySessionToken;
  }

  const res = await fetch('/api/session', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'Studionn88',
    },
  });

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const msg =
      typeof errPayload.error === 'string'
        ? errPayload.error
        : `Unable to initialize application session (${res.status})`;
    throw new DerivApiClientError(msg, res.status);
  }

  const data = (await res.json()) as { token?: string; expiresAt?: number };
  if (typeof data.token !== 'string' || data.token.length === 0) {
    throw new DerivApiClientError('Server did not return a valid session token', 500);
  }

  memorySessionToken = data.token;
  memorySessionExpiresAt =
    typeof data.expiresAt === 'number' ? data.expiresAt : Date.now() + 10 * 60_000;
  return memorySessionToken;
}

export function classifyDerivAccountCategory(
  rec: Record<string, unknown>,
  accountId: string,
  accountType: string,
): DerivAccountCategory {
  if (rec.is_virtual === true || rec.is_demo === true) {
    return 'demo';
  }
  if (rec.is_virtual === false || rec.is_demo === false) {
    return 'real';
  }
  const normalizedType = accountType.toLowerCase();
  if (
    normalizedType.includes('demo') ||
    normalizedType.includes('virtual') ||
    normalizedType.includes('practice')
  ) {
    return 'demo';
  }
  if (normalizedType.includes('real') || normalizedType.includes('live')) {
    return 'real';
  }
  if (accountId.toUpperCase().startsWith('VR')) {
    return 'demo';
  }
  return 'real';
}

export function normalizeDerivAccountsResponse(
  payload: unknown,
): DerivAccountSummary[] {
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as Record<string, unknown>;
  const dataObj =
    obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : null;

  const rawList = Array.isArray(obj.data)
    ? obj.data
    : Array.isArray(obj.accounts)
      ? obj.accounts
      : dataObj && Array.isArray(dataObj.accounts)
        ? dataObj.accounts
        : dataObj && Array.isArray(dataObj.items)
          ? dataObj.items
          : Array.isArray(obj.result)
            ? obj.result
            : Array.isArray(payload)
              ? payload
              : [];

  const parsed: DerivAccountSummary[] = [];

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const rawId =
      rec.account_id ?? rec.accountId ?? rec.loginid ?? rec.account ?? rec.id;
    if (typeof rawId !== 'string' || rawId.trim().length === 0) continue;

    const accountId = rawId.trim();
    const rawType =
      rec.account_type ??
      rec.accountType ??
      rec.type ??
      (rec.is_virtual === true || rec.is_demo === true
        ? 'demo'
        : rec.is_virtual === false || rec.is_demo === false
          ? 'real'
          : null);
    const accountType =
      typeof rawType === 'string' && rawType.trim().length > 0
        ? rawType.trim()
        : accountId.toUpperCase().startsWith('VR')
          ? 'demo'
          : 'real';

    const rawCurrency = rec.currency ?? rec.account_currency;
    const rawBalance = rec.balance ?? rec.available_balance;
    const rawStatus = rec.status ?? rec.account_status;

    parsed.push({
      accountId,
      accountType,
      category: classifyDerivAccountCategory(rec, accountId, accountType),
      currency:
        typeof rawCurrency === 'string' && rawCurrency.trim().length > 0
          ? rawCurrency.trim()
          : '—',
      balance:
        typeof rawBalance === 'number' || typeof rawBalance === 'string'
          ? String(rawBalance)
          : null,
      status:
        typeof rawStatus === 'string' && rawStatus.trim().length > 0
          ? rawStatus.trim()
          : null,
      raw: rec,
    });
  }

  return parsed;
}

function extractApiError(
  payload: Record<string, unknown>,
  status: number,
  fallback: string,
): DerivApiClientError {
  const code = typeof payload.code === 'string' ? payload.code : undefined;
  const details =
    payload.details && typeof payload.details === 'object'
      ? (payload.details as Record<string, unknown>)
      : null;

  let msg = fallback;
  if (typeof payload.error === 'string' && payload.error.trim().length > 0) {
    msg = payload.error.trim();
  } else if (details) {
    if (
      Array.isArray(details.errors) &&
      details.errors[0] &&
      typeof (details.errors[0] as Record<string, unknown>).message === 'string'
    ) {
      msg = String((details.errors[0] as Record<string, unknown>).message);
    } else if (
      details.error &&
      typeof details.error === 'object' &&
      typeof (details.error as Record<string, unknown>).message === 'string'
    ) {
      msg = String((details.error as Record<string, unknown>).message);
    }
  }
  return new DerivApiClientError(msg, status, code);
}

export async function fetchDerivAccounts(): Promise<{
  accounts: DerivAccountSummary[];
  rawResponse: unknown;
}> {
  const sessionToken = await ensureAppSessionToken();
  const response = await fetch('/api/deriv-accounts', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      Accept: 'application/json',
    },
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    if (response.status === 401) {
      clearInMemoryAppSession();
    }
    throw extractApiError(
      payload,
      response.status,
      `Deriv accounts request failed (${response.status})`,
    );
  }

  return {
    accounts: normalizeDerivAccountsResponse(payload),
    rawResponse: payload,
  };
}

export async function requestDerivAccountOtp(
  accountId: string,
): Promise<DerivOtpResult> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(accountId)) {
    throw new DerivApiClientError('Invalid Deriv account ID format', 400);
  }

  const sessionToken = await ensureAppSessionToken();
  const response = await fetch('/api/deriv-otp', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ accountId }),
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    if (response.status === 401) {
      clearInMemoryAppSession();
    }
    throw extractApiError(
      payload,
      response.status,
      `Unable to authenticate account (${response.status})`,
    );
  }

  const rawUrl = payload.url ?? payload.websocket_url;
  let normalizedWsUrl = '';
  let isValidDerivWss = false;
  if (typeof rawUrl === 'string' && rawUrl.trim().length > 0) {
    try {
      const trimmed = rawUrl.trim();
      const withOrigin =
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('ws://') ||
        trimmed.startsWith('wss://')
          ? trimmed
          : trimmed.startsWith('/')
            ? `https://api.derivws.com${trimmed}`
            : `https://api.derivws.com/${trimmed}`;
      const parsedUrl = new URL(withOrigin);
      if (parsedUrl.protocol === 'https:') {
        parsedUrl.protocol = 'wss:';
      }
      const host = parsedUrl.hostname.toLowerCase();
      const hasOtpParam = Boolean(parsedUrl.searchParams.get('otp')?.trim());
      isValidDerivWss =
        parsedUrl.protocol === 'wss:' &&
        hasOtpParam &&
        (host === 'derivws.com' ||
          host.endsWith('.derivws.com') ||
          host === 'deriv.com' ||
          host.endsWith('.deriv.com'));
      if (isValidDerivWss) {
        normalizedWsUrl = parsedUrl.toString();
      }
    } catch {
      isValidDerivWss = false;
    }
  }
  if (!isValidDerivWss) {
    throw new DerivApiClientError(
      'Invalid WebSocket OTP URL returned from server',
      502,
    );
  }

  return {
    url: normalizedWsUrl,
    expiresAt: Date.now() + 120_000,
    singleUse: true,
  };
}

export async function connectDerivAccount(
  accountId: string,
  callbacks: ConnectDerivAccountCallbacks = {},
): Promise<{ ws: WebSocket; otp: DerivOtpResult }> {
  const otp = await requestDerivAccountOtp(accountId);
  const ws = new WebSocket(otp.url);
  let pingTimer: ReturnType<typeof setInterval> | null = null;

  const stopPing = () => {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  ws.onopen = () => {
    ws.send(
      JSON.stringify({
        balance: 1,
        subscribe: 1,
      }),
    );
    pingTimer = setInterval(() => {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({ ping: 1 }));
      }
    }, 30_000);
    callbacks.onOpen?.();
  };

  ws.onmessage = (event: MessageEvent) => {
    try {
      const data = JSON.parse(String(event.data)) as Record<string, unknown>;
      callbacks.onMessage?.(data);

      if (data.error && typeof data.error === 'object') {
        const errObj = data.error as Record<string, unknown>;
        if (typeof errObj.message === 'string') {
          callbacks.onApiError?.(errObj.message);
        }
      }

      if (data.msg_type === 'balance') {
        if (data.balance && typeof data.balance === 'object') {
          const balObj = data.balance as Record<string, unknown>;
          const numericBalance = Number(balObj.balance ?? balObj.amount);
          if (Number.isFinite(numericBalance)) {
            callbacks.onBalance?.({
              balance: numericBalance,
              currency:
                typeof balObj.currency === 'string' && balObj.currency.trim().length > 0
                  ? balObj.currency.trim()
                  : '',
              loginid:
                typeof balObj.loginid === 'string' && balObj.loginid.trim().length > 0
                  ? balObj.loginid.trim()
                  : accountId,
              raw: balObj,
            });
          }
        } else if (
          typeof data.balance === 'number' ||
          typeof data.balance === 'string'
        ) {
          const numericBalance = Number(data.balance);
          if (Number.isFinite(numericBalance)) {
            callbacks.onBalance?.({
              balance: numericBalance,
              currency:
                typeof data.currency === 'string' && data.currency.trim().length > 0
                  ? data.currency.trim()
                  : '',
              loginid:
                typeof data.loginid === 'string' && data.loginid.trim().length > 0
                  ? data.loginid.trim()
                  : accountId,
              raw: data,
            });
          }
        }
      }
    } catch {
      // Ignore malformed JSON frames
    }
  };

  ws.onerror = () => {
    stopPing();
    callbacks.onError?.();
  };

  ws.onclose = (ev: CloseEvent) => {
    stopPing();
    callbacks.onClose?.(ev.code);
  };

  return { ws, otp };
}
