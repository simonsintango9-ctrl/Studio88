import {
  authorizeSessionRequest,
  extractDerivAccountIds,
  extractDerivAccountList,
  extractDerivErrorMessage,
  normalizeEnvCredential,
  parseRequestInput,
  readResponsePayload,
  sendJsonResult,
} from './_session.mjs';

function resolveAccountCategoryIsDemo(accountsResult, accountId) {
  const accounts = extractDerivAccountList(accountsResult);
  const match = accounts.find((acct) => {
    const id =
      acct.account_id ??
      acct.accountId ??
      acct.loginid ??
      acct.account ??
      acct.id;
    return typeof id === 'string' && id.trim() === accountId;
  });
  const typeStr = String(
    match?.account_type ?? match?.accountType ?? match?.type ?? '',
  ).toLowerCase();
  return (
    match?.is_virtual === true ||
    match?.is_demo === true ||
    typeStr.includes('demo') ||
    typeStr.includes('virtual') ||
    accountId.toUpperCase().startsWith('VR')
  );
}

const DERIV_API_BASE = 'https://api.derivws.com';

function extractOtpWebSocketUrl(result, accountsResult, accountId) {
  const directUrl =
    result?.data?.url ??
    result?.data?.websocket_url ??
    result?.websocket_url ??
    result?.url;
  const otpRaw = result?.data?.otp ?? result?.otp;
  const otpToken =
    typeof otpRaw === 'string' && otpRaw.trim().length > 0 ? otpRaw.trim() : null;

  if (typeof directUrl === 'string' && directUrl.trim().length > 0) {
    try {
      const trimmed = directUrl.trim();
      const normalizedInput =
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('ws://') ||
        trimmed.startsWith('wss://')
          ? trimmed
          : trimmed.startsWith('/')
            ? `${DERIV_API_BASE}${trimmed}`
            : `${DERIV_API_BASE}/${trimmed}`;

      const parsed = new URL(normalizedInput);
      if (parsed.protocol === 'https:') {
        parsed.protocol = 'wss:';
      }
      if (!parsed.searchParams.get('otp') && otpToken) {
        parsed.searchParams.set('otp', otpToken);
      }
      return parsed.toString();
    } catch {
      return null;
    }
  }

  if (otpToken) {
    const isDemo = resolveAccountCategoryIsDemo(accountsResult, accountId);
    const wsSegment = isDemo ? 'demo' : 'real';
    return `wss://api.derivws.com/trading/v1/options/ws/${wsSegment}?otp=${encodeURIComponent(otpToken)}`;
  }

  return null;
}

export default async (request) => {
  const { isWeb, method, headers, bodyText } = await parseRequestInput(request);

  if (method !== 'POST') {
    return sendJsonResult(isWeb, 405, {
      error: 'Method not allowed',
    });
  }

  const auth = authorizeSessionRequest(headers);
  if (!auth.ok) {
    return sendJsonResult(isWeb, auth.status, {
      error: auth.error,
    });
  }

  const token = normalizeEnvCredential(process.env.DERIV_PAT, 'Bearer ');
  const appId = normalizeEnvCredential(process.env.DERIV_APP_ID);

  if (!token || !appId) {
    const missing = [
      !token ? 'DERIV_PAT' : null,
      !appId ? 'DERIV_APP_ID' : null,
    ].filter(Boolean);
    return sendJsonResult(isWeb, 500, {
      code: 'CREDENTIALS_NOT_CONFIGURED',
      missing,
      error: `Credentials not configured (${missing.join(', ')})`,
    });
  }

  try {
    const parsed = JSON.parse(bodyText || '{}');
    const accountId = parsed?.accountId;

    if (
      typeof accountId !== 'string' ||
      accountId.length > 64 ||
      !/^[A-Za-z0-9_-]+$/.test(accountId)
    ) {
      return sendJsonResult(isWeb, 400, {
        error: 'Invalid account ID',
      });
    }

    // Verify account ownership against the connected user's live Deriv accounts list
    const accountsResponse = await fetch(
      'https://api.derivws.com/trading/v1/options/accounts',
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Deriv-App-ID': appId,
          Accept: 'application/json',
        },
      },
    );

    const accountsResult = await readResponsePayload(accountsResponse);

    if (!accountsResponse.ok) {
      return sendJsonResult(isWeb, accountsResponse.status, {
        error: extractDerivErrorMessage(
          accountsResult,
          'Unable to verify account ownership with Deriv',
        ),
      });
    }

    const ownedIds = extractDerivAccountIds(accountsResult);
    if (!ownedIds.has(accountId)) {
      return sendJsonResult(isWeb, 403, {
        error: 'Selected account does not belong to the connected user',
      });
    }

    const response = await fetch(
      `https://api.derivws.com/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Deriv-App-ID': appId,
          Accept: 'application/json',
        },
      },
    );

    const result = await readResponsePayload(response);

    if (!response.ok) {
      return sendJsonResult(isWeb, response.status, {
        error: extractDerivErrorMessage(result, 'Could not generate account OTP'),
        details: result,
      });
    }

    const otpUrl = extractOtpWebSocketUrl(result, accountsResult, accountId);
    let isValidDerivWss = false;
    if (typeof otpUrl === 'string') {
      try {
        const parsedOtpUrl = new URL(otpUrl);
        const host = parsedOtpUrl.hostname.toLowerCase();
        const hasOtpParam = Boolean(parsedOtpUrl.searchParams.get('otp')?.trim());
        isValidDerivWss =
          parsedOtpUrl.protocol === 'wss:' &&
          hasOtpParam &&
          (host === 'derivws.com' ||
            host.endsWith('.derivws.com') ||
            host === 'deriv.com' ||
            host.endsWith('.deriv.com'));
      } catch {
        isValidDerivWss = false;
      }
    }

    if (!isValidDerivWss) {
      return sendJsonResult(isWeb, 502, {
        error: 'Invalid WebSocket OTP URL returned by Deriv (missing wss:// or otp query parameter)',
      });
    }

    const isDemo = resolveAccountCategoryIsDemo(accountsResult, accountId);

    return sendJsonResult(isWeb, 200, {
      url: otpUrl,
      accountType: isDemo ? 'demo' : 'real',
    });
  } catch {
    return sendJsonResult(isWeb, 500, {
      error: 'Account connection failed',
    });
  }
};
