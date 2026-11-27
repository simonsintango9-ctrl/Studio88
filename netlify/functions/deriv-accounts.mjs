import { fetchDerivAccountsViaV3 } from './_derivV3Fallback.mjs';
import {
  authorizeSessionRequest,
  extractDerivErrorMessage,
  normalizeEnvCredential,
  parseRequestInput,
  readResponsePayload,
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
      error: `Deriv credentials are not configured (${missing.join(', ')})`,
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

    const result = await readResponsePayload(response);

    if (!response.ok) {
      const v1Message = extractDerivErrorMessage(result, 'Deriv account request failed');
      if (response.status === 401) {
        try {
          const v3Result = await fetchDerivAccountsViaV3(token, appId);
          return sendJsonResult(isWeb, 200, v3Result);
        } catch {
          return sendJsonResult(isWeb, 401, {
            code: 'DERIV_AUTH_REJECTED',
            error: `Deriv rejected DERIV_APP_ID / DERIV_PAT (${v1Message})`,
            details: result,
          });
        }
      }
      return sendJsonResult(isWeb, response.status, {
        error: v1Message,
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
