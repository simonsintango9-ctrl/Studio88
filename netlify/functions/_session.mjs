import crypto from 'node:crypto';

// Runtime-generated ephemeral signing key when APP_SESSION_SECRET is not provisioned.
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 15 * 60 * 1000;

function getSessionSecret() {
  const configured = process.env.APP_SESSION_SECRET;
  if (typeof configured === 'string' && configured.trim().length >= 16) {
    return configured.trim();
  }
  return EPHEMERAL_SESSION_SECRET;
}

export function createAppSessionToken(subject = 'studionn88-session') {
  const payload = {
    sub: subject,
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return {
    token: `${encodedPayload}.${sig}`,
    expiresAt: payload.exp,
  };
}

export function verifyAppSessionToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (!payload || typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function readHeader(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') {
    return headers.get(name);
  }
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return null;
}

export function isSameOriginRequest(headers) {
  const origin = readHeader(headers, 'origin');
  const host = readHeader(headers, 'x-forwarded-host') || readHeader(headers, 'host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) return false;
    } catch {
      return false;
    }
  }
  const secFetchSite = readHeader(headers, 'sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }
  return true;
}

export function authorizeSessionRequest(headers) {
  if (!isSameOriginRequest(headers)) {
    return { ok: false, status: 403, error: 'Cross-origin access denied' };
  }

  const authHeader = readHeader(headers, 'authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifyAppSessionToken(token);
    if (!verified) {
      return { ok: false, status: 401, error: 'Invalid or expired application session' };
    }
    return { ok: true, session: verified };
  }

  return { ok: false, status: 401, error: 'Authenticated application session required' };
}

export function isWebRequest(req) {
  return typeof Request !== 'undefined' && req instanceof Request;
}

export async function parseRequestInput(request) {
  if (isWebRequest(request)) {
    const text = await request.text();
    return {
      isWeb: true,
      method: request.method.toUpperCase(),
      headers: request.headers,
      bodyText: text,
    };
  }
  return {
    isWeb: false,
    method: String(request?.httpMethod || request?.method || 'GET').toUpperCase(),
    headers: request?.headers || {},
    bodyText: typeof request?.body === 'string' ? request.body : JSON.stringify(request?.body ?? {}),
  };
}

export function sendJsonResult(isWeb, statusCode, payload, extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  };
  const body = JSON.stringify(payload);
  if (isWeb) {
    return new Response(body, { status: statusCode, headers });
  }
  return {
    statusCode,
    headers,
    body,
  };
}

export function extractDerivAccountList(result) {
  if (!result || typeof result !== 'object') return [];
  const rawList = Array.isArray(result.data)
    ? result.data
    : Array.isArray(result.accounts)
      ? result.accounts
      : Array.isArray(result.data?.accounts)
        ? result.data.accounts
        : Array.isArray(result)
          ? result
          : [];
  return rawList.filter((item) => item && typeof item === 'object');
}

export function extractDerivAccountIds(result) {
  const list = extractDerivAccountList(result);
  const ids = new Set();
  for (const acct of list) {
    const id = acct.account_id ?? acct.accountId ?? acct.loginid ?? acct.id;
    if (typeof id === 'string' && id.trim().length > 0) {
      ids.add(id.trim());
    }
  }
  return ids;
}
