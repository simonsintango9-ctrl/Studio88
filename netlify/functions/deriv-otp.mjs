import {
  authorizeSessionRequest,
  extractDerivAccountIds,
  parseRequestInput,
  sendJsonResult,
} from './_session.mjs';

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

  const token = process.env.DERIV_PAT;
  const appId = process.env.DERIV_APP_ID;

  if (!token || !appId) {
    return sendJsonResult(isWeb, 500, {
      error: 'Credentials not configured',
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

    if (!accountsResponse.ok) {
      return sendJsonResult(isWeb, accountsResponse.status, {
        error: 'Unable to verify account ownership with Deriv',
      });
    }

    const accountsResult = await accountsResponse.json();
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
        },
      },
    );

    const result = await response.json();

    if (!response.ok) {
      return sendJsonResult(isWeb, response.status, {
        error: 'Could not generate account OTP',
        details: result,
      });
    }

    const otpUrl = result?.data?.url;
    let isValidDerivWss = false;
    if (typeof otpUrl === 'string') {
      try {
        const parsedOtpUrl = new URL(otpUrl);
        const host = parsedOtpUrl.hostname.toLowerCase();
        isValidDerivWss =
          parsedOtpUrl.protocol === 'wss:' &&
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
        error: 'Invalid WebSocket OTP URL returned by Deriv',
      });
    }

    return sendJsonResult(isWeb, 200, {
      url: otpUrl,
    });
  } catch {
    return sendJsonResult(isWeb, 500, {
      error: 'Account connection failed',
    });
  }
};
