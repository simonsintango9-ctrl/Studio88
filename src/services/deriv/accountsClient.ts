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
    throw new Error(`Unable to initialize application session (${res.status})`);
  }

  const data = (await res.json()) as { token?: string; expiresAt?: number };
  if (typeof data.token !== 'string' || data.token.length === 0) {
    throw new Error('Server did not return a valid session token');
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
        : Array.isArray(payload)
          ? payload
          : [];

  const parsed: DerivAccountSummary[] = [];

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const rawId = rec.account_id ?? rec.accountId ?? rec.loginid ?? rec.id;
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
        : 'unspecified';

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
    const msg =
      typeof payload.error === 'string'
        ? payload.error
        : `Deriv accounts request failed (${response.status})`;
    throw new Error(msg);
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
    throw new Error('Invalid Deriv account ID format');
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
    const msg =
      typeof payload.error === 'string'
        ? payload.error
        : `Unable to authenticate account (${response.status})`;
    throw new Error(msg);
  }

  const url = payload.url;
  let isValidDerivWss = false;
  if (typeof url === 'string') {
    try {
      const parsedUrl = new URL(url);
      const host = parsedUrl.hostname.toLowerCase();
      isValidDerivWss =
        parsedUrl.protocol === 'wss:' &&
        (host === 'derivws.com' ||
          host.endsWith('.derivws.com') ||
          host === 'deriv.com' ||
          host.endsWith('.deriv.com'));
    } catch {
      isValidDerivWss = false;
    }
  }
  if (!isValidDerivWss) {
    throw new Error('Invalid WebSocket OTP URL returned from server');
  }

  return {
    url: url as string,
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

  ws.onopen = () => {
    ws.send(
      JSON.stringify({
        balance: 1,
        subscribe: 1,
      }),
    );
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

      if (data.msg_type === 'balance' && data.balance && typeof data.balance === 'object') {
        const balObj = data.balance as Record<string, unknown>;
        const numericBalance = Number(balObj.balance);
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
      }
    } catch {
      // Ignore malformed JSON frames
    }
  };

  ws.onerror = () => {
    callbacks.onError?.();
  };

  ws.onclose = (ev: CloseEvent) => {
    callbacks.onClose?.(ev.code);
  };

  return { ws, otp };
}
