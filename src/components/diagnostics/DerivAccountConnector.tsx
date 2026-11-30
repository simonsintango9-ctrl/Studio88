import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Link2,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Wallet,
} from 'lucide-react';
import { useAccountStore } from '../../stores/useAccountStore';

export function DerivAccountConnector() {
  const {
    accounts,
    selectedCategory,
    selectedAccountId,
    channels,
    isLoadingAccounts,
    hasLoadedAccounts,
    accountsError,
    credentialsRejected,
    isConnectingOtp,
    otpError,
    otpExpiresAt,
    otpUsed,
    socketStatus,
    socketMessage,
    connectedAccountId,
    liveBalance,
    liveCurrency,
    loadAccounts,
    selectCategory,
    selectAccountId,
    connectCategorySocket,
    connectBothAccountSockets,
    disconnectCategorySocket,
  } = useAccountStore();

  const [otpSecondsLeft, setOtpSecondsLeft] = useState<number>(0);

  useEffect(() => {
    if (!otpExpiresAt) {
      setOtpSecondsLeft(0);
      return;
    }
    const updateTimer = () => {
      const remaining = Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 1000));
      setOtpSecondsLeft(remaining);
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [otpExpiresAt]);

  const demoAccounts = accounts.filter((a) => a.category === 'demo');
  const realAccounts = accounts.filter((a) => a.category === 'real');
  const filteredAccounts =
    selectedCategory === 'demo' ? demoAccounts : realAccounts;

  return (
    <section className="rounded-xl border border-slate-300 dark:border-[#1E2A4A] bg-white dark:bg-[#0D1528] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#E11D2E] dark:text-rose-400" />
            <span>Authenticated Real &amp; Demo Account WebSockets (OTP)</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Connects both Demo (<span className="font-mono">/trading/v1/options/ws/demo</span>) and Real (<span className="font-mono">/trading/v1/options/ws/real</span>) WebSockets using single-use 120s OTP URLs from <span className="font-mono">/api/deriv-otp</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAccounts({ autoConnect: true })}
          disabled={isLoadingAccounts}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#E11D2E] hover:bg-[#BE123C] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAccounts ? 'animate-spin' : ''}`} />
          <span>{isLoadingAccounts ? 'Loading Accounts…' : 'Load Deriv Accounts'}</span>
        </button>
      </div>

      {/* Independent Real & Demo WebSocket Channel Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {(['demo', 'real'] as const).map((cat) => {
          const ch = channels[cat];
          const isOpen = ch.status === 'OPEN';
          const isConn = ch.status === 'CONNECTING';
          const catList = cat === 'demo' ? demoAccounts : realAccounts;
          const targetId = ch.accountId ?? catList[0]?.accountId ?? '';

          return (
            <div
              key={cat}
              className="rounded-lg border border-slate-300 dark:border-[#1E2A4A] bg-slate-100 dark:bg-[#080D1B] p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-slate-950 dark:text-slate-100">
                  {cat === 'real' ? 'Real Account WebSocket' : 'Demo Account WebSocket'}
                </div>
                <span
                  className={`font-mono font-bold text-[11px] ${
                    isOpen
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : ch.status === 'ERROR'
                        ? 'text-red-700 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {ch.status}
                </span>
              </div>

              <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
                {ch.endpointBase}
              </div>

              <div className="flex items-center justify-between font-mono tabular-nums pt-1">
                <span className="text-slate-700 dark:text-slate-300">
                  {targetId || 'No account loaded'}
                </span>
                <span className="font-bold text-[#E11D2E] dark:text-rose-400">
                  {ch.balance !== null
                    ? `${ch.balance.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })} ${ch.currency ?? ''}`
                    : '—'}
                </span>
              </div>

              <div className="pt-1 flex items-center justify-end gap-2">
                {isOpen ? (
                  <button
                    type="button"
                    onClick={() => disconnectCategorySocket(cat)}
                    className="px-2.5 py-1 rounded bg-slate-200 dark:bg-[#15203B] border border-slate-400 dark:border-[#26355C] text-slate-900 dark:text-slate-200 font-medium cursor-pointer"
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!targetId || isConn}
                    onClick={() => connectCategorySocket(cat, targetId)}
                    className="px-2.5 py-1 rounded bg-[#E11D2E] hover:bg-[#BE123C] text-white font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {isConn ? 'Connecting…' : `Connect ${cat === 'real' ? 'Real' : 'Demo'} WS`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-lg bg-slate-100 dark:bg-[#080D1B] border border-slate-300 dark:border-[#1E2A4A] p-3 text-xs text-slate-700 dark:text-slate-400 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
        <span>
          Server-side protection active: <span className="font-mono text-slate-900 dark:text-slate-200">DERIV_PAT</span> and <span className="font-mono text-slate-900 dark:text-slate-200">DERIV_APP_ID</span> stay exclusively on the server, requests require an authenticated in-memory application session, and OTP requests validate account ownership before opening a 120-second single-use WebSocket.
        </span>
      </div>

      {accountsError && (
        <div
          role="alert"
          className="rounded-md border border-red-400 dark:border-rose-500/35 bg-red-100 dark:bg-rose-500/10 px-3 py-2 text-xs text-red-900 dark:text-rose-200 space-y-1"
        >
          <div className="font-semibold">{accountsError}</div>
          <div className="text-[11px]">
            {credentialsRejected ? (
              <>
                Ensure <span className="font-mono font-semibold">DERIV_APP_ID</span> is an
                active Personal Access Token (PAT) App ID registered at{' '}
                <span className="font-mono font-semibold">developers.deriv.com</span>{' '}
                matching your <span className="font-mono font-semibold">DERIV_PAT</span>{' '}
                (<span className="font-mono">read</span> /{' '}
                <span className="font-mono">trade</span> scopes).
              </>
            ) : (
              <>
                Ensure <span className="font-mono">DERIV_PAT</span> and{' '}
                <span className="font-mono">DERIV_APP_ID</span> are configured in server
                secrets.
              </>
            )}
          </div>
        </div>
      )}

      {hasLoadedAccounts && accounts.length === 0 && !accountsError && (
        <div className="rounded-md border border-slate-300 dark:border-[#1E2A4A] bg-slate-100 dark:bg-[#080D1B] px-3 py-2.5 text-xs text-slate-700 dark:text-slate-300">
          Deriv returned zero accounts for the configured token.
        </div>
      )}

      {accounts.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter Demo or Real accounts"
              className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[#080D1B] border border-slate-300 dark:border-[#1E2A4A]"
            >
              <button
                type="button"
                aria-pressed={selectedCategory === 'demo'}
                onClick={() => selectCategory('demo')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  selectedCategory === 'demo'
                    ? 'bg-amber-600 text-white dark:bg-amber-500/20 dark:text-amber-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                Demo Account ({demoAccounts.length})
              </button>
              <button
                type="button"
                aria-pressed={selectedCategory === 'real'}
                onClick={() => selectCategory('real')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  selectedCategory === 'real'
                    ? 'bg-[#E11D2E] text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                Real Account ({realAccounts.length})
              </button>
            </div>

            {socketStatus === 'OPEN' && liveBalance !== null && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#080D1B] border border-emerald-500/40 font-mono tabular-nums text-xs">
                <Wallet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span className="text-slate-600 dark:text-slate-400 font-sans">
                  Live Balance ({connectedAccountId}):
                </span>
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {liveBalance.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  {liveCurrency ?? ''}
                </strong>
              </div>
            )}
          </div>

          {filteredAccounts.length === 0 ? (
            <div className="rounded-md border border-slate-300 dark:border-[#1E2A4A] bg-slate-100 dark:bg-[#080D1B] px-3 py-2.5 text-xs text-slate-700 dark:text-slate-300">
              No {selectedCategory === 'demo' ? 'Demo' : 'Real'} accounts returned by Deriv.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
                <thead>
                  <tr className="text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-[#1E2A4A]">
                    <th className="py-2 pr-3 font-sans font-medium">Select</th>
                    <th className="py-2 px-2 font-sans font-medium">Account ID</th>
                    <th className="py-2 px-2 font-sans font-medium">Account Type</th>
                    <th className="py-2 px-2 font-sans font-medium">Currency</th>
                    <th className="py-2 pl-2 text-right font-sans font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                  {filteredAccounts.map((acct) => {
                    const selected = selectedAccountId === acct.accountId;
                    const ch = channels[acct.category];
                    const displayBalance =
                      ch.status === 'OPEN' &&
                      ch.accountId === acct.accountId &&
                      ch.balance !== null
                        ? ch.balance.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        : acct.balance ?? '—';
                    return (
                      <tr
                        key={acct.accountId}
                        onClick={() => selectAccountId(acct.accountId)}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-rose-50/70 dark:bg-rose-500/10'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2 pr-3">
                          <input
                            type="radio"
                            name="deriv-account-select"
                            checked={selected}
                            onChange={() => selectAccountId(acct.accountId)}
                            className="accent-[#E11D2E]"
                          />
                        </td>
                        <td className="py-2 px-2 font-semibold text-[#E11D2E] dark:text-rose-300">
                          {acct.accountId}
                        </td>
                        <td className="py-2 px-2 font-sans text-slate-900 dark:text-slate-200">
                          {acct.accountType}
                        </td>
                        <td className="py-2 px-2 text-slate-800 dark:text-slate-300">
                          {acct.currency}
                        </td>
                        <td className="py-2 pl-2 text-right text-slate-950 dark:text-slate-100">
                          {displayBalance}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#1E2A4A]">
            <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
              <span>Selected: </span>
              <strong className="text-slate-950 dark:text-slate-100">
                {selectedAccountId || 'None'}
              </strong>
              {otpExpiresAt && (
                <span className="ml-3 text-slate-600 dark:text-slate-400">
                  OTP Window: {otpSecondsLeft > 0 ? `${otpSecondsLeft}s left` : 'Expired'} ·{' '}
                  {otpUsed ? 'Single-use consumed' : 'Unused'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {demoAccounts.length > 0 && realAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={() => connectBothAccountSockets()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-200 dark:bg-[#15203B] text-slate-900 dark:text-slate-200 border border-slate-400 dark:border-[#26355C] text-xs font-semibold hover:bg-slate-300 dark:hover:bg-[#1D2B4F] cursor-pointer"
                >
                  Connect Both WS
                </button>
              )}

              {socketStatus === 'OPEN' && (
                <button
                  type="button"
                  onClick={() => disconnectCategorySocket(selectedCategory)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-200 dark:bg-[#15203B] text-slate-900 dark:text-slate-200 border border-slate-400 dark:border-[#26355C] text-xs font-semibold hover:bg-slate-300 dark:hover:bg-[#1D2B4F] cursor-pointer"
                >
                  <Unplug className="w-3.5 h-3.5" />
                  <span>Disconnect OTP WS</span>
                </button>
              )}

              <button
                type="button"
                disabled={!selectedAccountId || isConnectingOtp}
                onClick={() => connectCategorySocket(selectedCategory, selectedAccountId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#E11D2E] hover:bg-[#BE123C] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>
                  {isConnectingOtp ? 'Generating OTP…' : 'Connect Authenticated WS'}
                </span>
              </button>
            </div>
          </div>

          {otpError && (
            <div
              role="alert"
              className="rounded-md border border-red-400 dark:border-rose-500/35 bg-red-100 dark:bg-rose-500/10 px-3 py-2 text-xs text-red-900 dark:text-rose-200"
            >
              {otpError}
            </div>
          )}

          {socketMessage && (
            <div className="rounded-md border border-slate-300 dark:border-[#1E2A4A] bg-slate-100 dark:bg-[#080D1B] px-3 py-2 text-xs text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  socketStatus === 'OPEN'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : socketStatus === 'ERROR'
                      ? 'text-red-700 dark:text-rose-400'
                      : 'text-amber-700 dark:text-amber-300'
                }`}
              />
              <span>{socketMessage}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
