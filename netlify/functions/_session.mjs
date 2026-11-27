import crypto from 'node:crypto';

// Process-local fallback secret when no env vars exist at all (local unconfigured dev).
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 15 * 60 * 1000;

export function normalizeEnvCredential(raw, stripPrefix = '') {
  if (typeof raw !== 'string') return '';
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (stripPrefix && val.toLowerCase().startsWith(stripPrefix.toLowerCase())) {
    val = val.slice(stripPrefix.length).trim();
  }
  return val;
}

function getSessionSecret() {
  const configured = process.env.APP_SESSION_SECRET;
  if (typeof configured === 'string' && configured.trim().length >= 16) {
    return configured.trim();
  }

  // In multi-function Netlify deployments where APP_SESSION_SECRET may not be set,
  // derive a deterministic HMAC key from server-only env secrets shared across functions.
  const derivPat = normalizeEnvCredential(process.env.DERIV_PAT, 'Bearer ');
  const derivAppId = normalizeEnvCredential(process.env.DERIV_APP_ID);
  const siteScope =
    process.env.SITE_ID ||
    process.env.NETLIFY_SITE_ID ||
    process.env.APPLET_ID ||
    '';

  if (derivPat || derivAppId || siteScope) {
    return crypto
      .createHmac('sha256', 'studionn88-server-session-key-v1')
      .update(`${derivPat}|${derivAppId}|${siteScope}`)
      .digest('hex');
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

function getAllowedHosts(headers) {
  const allowed = new Set();

  const addHost = (val) => {
    if (typeof val !== 'string') return;
    for (const part of val.split(',')) {
      const trimmed = part.trim().toLowerCase();
      if (trimmed) allowed.add(trimmed);
    }
  };

  addHost(readHeader(headers, 'x-forwarded-host'));
  addHost(readHeader(headers, 'host'));

  const envUrls = [
    process.env.APP_URL,
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.DEPLOY_URL,
  ];
  for (const candidate of envUrls) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      try {
        allowed.add(new URL(candidate.trim()).host.toLowerCase());
      } catch {
        // Ignore malformed URL env values
      }
    }
  }

  const referer = readHeader(headers, 'referer');
  if (typeof referer === 'string' && referer.trim().length > 0) {
    try {
      allowed.add(new URL(referer.trim()).host.toLowerCase());
    } catch {
      // Ignore malformed referer
    }
  }

  return allowed;
}

export function isSameOriginRequest(headers) {
  const origin = readHeader(headers, 'origin');
  const allowedHosts = getAllowedHosts(headers);

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  const secFetchSite = readHeader(headers, 'sec-fetch-site');
  if (
    secFetchSite &&
    secFetchSite !== 'same-origin' &&
    secFetchSite !== 'same-site' &&
    secFetchSite !== 'none'
  ) {
    // Allow if Origin explicitly verified against allowed app host (e.g. iframe proxy).
    if (!origin) return false;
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
  return (
    Boolean(req) &&
    typeof req.text === 'function' &&
    typeof req.method === 'string'
  );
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
    bodyText:
      typeof request?.body === 'string'
        ? request.body
        : JSON.stringify(request?.body ?? {}),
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

export async function readResponsePayload(response) {
  if (typeof response?.text === 'function') {
    const rawText = await response.text();
    if (!rawText) return {};
    try {
      return JSON.parse(rawText);
    } catch {
      return { message: rawText.trim() };
    }
  }
  if (typeof response?.json === 'function') {
    return await response.json().catch(() => ({}));
  }
  return {};
}

export function extractDerivErrorMessage(result, fallback) {
  if (!result || typeof result !== 'object') return fallback;
  if (Array.isArray(result.errors) && result.errors[0]?.message) {
    return String(result.errors[0].message);
  }
  if (result.error && typeof result.error === 'object' && result.error.message) {
    return String(result.error.message);
  }
  if (typeof result.error === 'string' && result.error.trim().length > 0) {
    return result.error.trim();
  }
  if (typeof result.message === 'string' && result.message.trim().length > 0) {
    return result.message.trim();
  }
  return fallback;
}

export function extractDerivAccountList(result) {
  if (!result || typeof result !== 'object') return [];
  const rawList = Array.isArray(result.data)
    ? result.data
    : Array.isArray(result.accounts)
      ? result.accounts
      : Array.isArray(result.data?.accounts)
        ? result.data.accounts
        : Array.isArray(result.data?.items)
          ? result.data.items
          : Array.isArray(result.result)
            ? result.result
            : Array.isArray(result)
              ? result
              : [];
  return rawList.filter((item) => item && typeof item === 'object');
}

export function extractDerivAccountIds(result) {
  const list = extractDerivAccountList(result);
  const ids = new Set();
  for (const acct of list) {
    const id =
      acct.account_id ??
      acct.accountId ??
      acct.loginid ??
      acct.account ??
      acct.id;
    if (typeof id === 'string' && id.trim().length > 0) {
      ids.add(id.trim());
    }
  }
  return ids;
}
