export async function fetchDerivAccountsViaV3(token, appId) {
  if (typeof globalThis.WebSocket !== 'function') {
    throw new Error('Server WebSocket client is unavailable');
  }

  const wsUrl = `wss://ws.derivws.com/websockets/v3?app_id=${encodeURIComponent(appId)}`;

  return await new Promise((resolve, reject) => {
    let settled = false;
    let authData = null;

    const ws = new globalThis.WebSocket(wsUrl);
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {
          // Ignore close errors
        }
        reject(new Error('Deriv WebSocket v3 fallback timed out'));
      }
    }, 3500);

    const finishOk = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        ws.close();
      } catch {
        // Ignore close errors
      }
      resolve(payload);
    };

    const finishErr = (message) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        ws.close();
      } catch {
        // Ignore close errors
      }
      reject(new Error(message));
    };

    ws.onopen = () => {
      ws.send(JSON.stringify({ authorize: token }));
    };

    ws.onerror = () => {
      finishErr('Unable to connect to Deriv WebSocket v3');
    };

    ws.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.error) {
        finishErr(msg.error.message || 'Deriv WebSocket v3 authorization failed');
        return;
      }

      if (msg.msg_type === 'authorize' && msg.authorize) {
        authData = msg.authorize;
        ws.send(JSON.stringify({ balance: 1, account: 'all' }));
        return;
      }

      if (msg.msg_type === 'balance' && authData) {
        const allBalances = msg.balance?.accounts || {};
        const list = Array.isArray(authData.account_list) ? authData.account_list : [];
        const mapped = list.map((acct) => {
          const id = acct.loginid;
          const isDemo = acct.is_virtual === 1 || acct.is_virtual === true;
          const balEntry = allBalances[id];
          const balanceVal =
            balEntry && balEntry.balance !== undefined
              ? balEntry.balance
              : id === authData.loginid
                ? authData.balance
                : null;
          return {
            account_id: id,
            account_type: isDemo ? 'demo' : 'real',
            is_virtual: isDemo,
            currency: balEntry?.currency || acct.currency || authData.currency || 'USD',
            balance: balanceVal,
            status: acct.is_disabled ? 'disabled' : 'active',
            landing_company_name: acct.landing_company_name,
          };
        });

        finishOk({
          source: 'deriv-ws-v3',
          data: mapped,
        });
      }
    };
  });
}
