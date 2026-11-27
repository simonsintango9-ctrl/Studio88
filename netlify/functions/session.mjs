import {
  createAppSessionToken,
  isSameOriginRequest,
  parseRequestInput,
  readHeader,
  sendJsonResult,
} from './_session.mjs';

export default async (request) => {
  const { isWeb, method, headers } = await parseRequestInput(request);

  if (method !== 'POST') {
    return sendJsonResult(isWeb, 405, { error: 'Method not allowed' });
  }

  if (!isSameOriginRequest(headers)) {
    return sendJsonResult(isWeb, 403, { error: 'Cross-origin session request denied' });
  }

  const requestedWith = readHeader(headers, 'x-requested-with');
  if (requestedWith !== 'Studionn88') {
    return sendJsonResult(isWeb, 403, { error: 'Invalid application request header' });
  }

  const session = createAppSessionToken('studionn88-client');
  return sendJsonResult(isWeb, 200, session);
};
