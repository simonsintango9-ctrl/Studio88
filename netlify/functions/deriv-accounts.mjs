import {
  authorizeSessionRequest,
  parseRequestInput,
  sendJsonResult,
} from './_session.mjs';

export default async (request) => {
  const { isWeb, method, headers } = await parseRequestInput(request);

  if (method !== 'GET') {
    return sendJsonResult(isWeb, 405, { error: 'Method not allowed' });
  }

  const auth = authorizeSessionRequest(headers);
  if (!auth.ok) {
    return sendJsonResult(isWeb, auth.status, { error: auth.error });
  }

  const token = process.env.DERIV_PAT;
  const appId = process.env.DERIV_APP_ID;

  if (!token || !appId) {
    return sendJsonResult(isWeb, 500, {
      error: 'Deriv credentials are not configured',
    });
  }

  try {
    const response = await fetch(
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

    const result = await response.json();

    if (!response.ok) {
      return sendJsonResult(isWeb, response.status, {
        error: 'Deriv account request failed',
        details: result,
      });
    }

    return sendJsonResult(isWeb, 200, result);
  } catch {
    return sendJsonResult(isWeb, 500, {
      error: 'Unable to connect to Deriv',
    });
  }
};
