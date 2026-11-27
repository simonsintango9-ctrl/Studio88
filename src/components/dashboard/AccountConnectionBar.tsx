import {
  AlertTriangle,
  KeyRound,
  Link2,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Wallet,
} from 'lucide-react';
import { useAccountStore } from '../../stores/useAccountStore';

export function AccountConnectionBar() {
  const {
    accounts,
    selectedCategory,
    selectedAccountId,
    isLoadingAccounts,
    hasLoadedAccounts,
    accountsError,
    credentialsMissing,
    credentialsRejected,
    isConnectingOtp,
    otpError,
    socketStatus,
    connectedAccountId,
    liveBalance,
    liveCurrency,
    loadAccounts,
    selectCategory,
    selectAccountId,
    connectSelectedAccount,
    disconnectAccountSocket,
  } = useAccountStore();

  const demoAccounts = accounts.filter((a) => a.category === 'demo');
  const realAccounts = accounts.filter((a) => a.category === 'real');
  const filteredAccounts =
    selectedCategory === 'demo' ? demoAccounts : realAccounts;
  const activeAccount =
    accounts.find((a) => a.accountId === selectedAccountId) ?? null;

  const isConnected = socketStatus === 'OPEN';
  const isConnecting = isConnectingOtp || socketStatus === 'CONNECTING';
  const displayedBalance =
    isConnected && liveBalance !== null
      ? liveBalance.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : activeAccount?.balance ?? '—';
  const displayedCurrency =
    isConnected && liveCurrency
      ? liveCurrency
      : activeAccount?.currency ?? '';

  return (
    <section
      aria-label="Deriv Account Connection"
      className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] px-4 py-3 space-y-2.5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Account Mode (Demo / Real) & Account Selector */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 mr-1">
            <KeyRound className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-300" />
            <span>Deriv Account</span>
          </div>

          <button
            type="button"
            onClick={() => loadAccounts({ autoConnect: true })}
            disabled={isLoadingAccounts}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 dark:bg-[#111A2E] border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-200 hover:border-cyan-700 dark:hover:border-cyan-400 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoadingAccounts ? 'animate-spin' : ''}`}
            />
            <span>
              {isLoadingAccounts
                ? 'Loading…'
                : hasLoadedAccounts
                  ? 'Refresh Accounts'
                  : 'Load Accounts'}
            </span>
          </button>

          {/* Demo Account vs Real Account Selector */}
          <div
            role="group"
            aria-label="Account type selector"
            className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === 'demo'}
              onClick={() => selectCategory('demo')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === 'demo'
                  ? 'bg-amber-600 text-white dark:bg-amber-500/20 dark:text-amber-300 font-semibold'
                  : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
              }`}
            >
              Demo Account{hasLoadedAccounts ? ` (${demoAccounts.length})` : ''}
            </button>
            <button
              type="button"
              aria-pressed={selectedCategory === 'real'}
              onClick={() => selectCategory('real')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === 'real'
                  ? 'bg-emerald-700 text-white dark:bg-emerald-500/20 dark:text-emerald-300 font-semibold'
                  : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
              }`}
            >
              Real Account{hasLoadedAccounts ? ` (${realAccounts.length})` : ''}
            </button>
          </div>

          {filteredAccounts.length > 0 && (
            <select
              aria-label="Select Deriv account"
              value={selectedAccountId}
              onChange={(e) => selectAccountId(e.target.value)}
              className="px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-xs font-mono text-slate-950 dark:text-slate-100"
            >
              {filteredAccounts.map((acct) => (
                <option key={acct.accountId} value={acct.accountId}>
                  {acct.accountId} ({acct.accountType} · {acct.currency})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Right: Subscribed Live Balance & Connect / Disconnect Action */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
          <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 font-mono tabular-nums text-xs">
            <Wallet className="w-3.5 h-3.5 text-red-700 dark:text-red-400 shrink-0" />
            <span className="font-sans text-slate-600 dark:text-slate-400">
              Balance:
            </span>
            <span className="font-bold text-red-700 dark:text-red-400">
              {displayedBalance}
              {displayedCurrency && displayedCurrency !== '—'
                ? ` ${displayedCurrency}`
                : ''}
            </span>
            {isConnected && connectedAccountId && (
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                · WS OPEN ({connectedAccountId})
              </span>
            )}
          </div>

          {isConnected ? (
            <button
              type="button"
              onClick={disconnectAccountSocket}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-200 border border-slate-400 dark:border-slate-700 text-xs font-semibold hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>Disconnect WS</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!selectedAccountId || isConnecting}
              onClick={() => connectSelectedAccount()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>
                {isConnecting ? 'Connecting WS…' : 'Connect Account WS'}
              </span>
            </button>
          )}
        </div>
      </div>

      {(accountsError || otpError) && (
        <div
          role="alert"
          className="rounded-md border border-red-400 dark:border-red-500/35 bg-red-100 dark:bg-red-500/10 px-3 py-2 text-xs text-red-900 dark:text-red-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700 dark:text-red-300" />
          <div className="space-y-0.5">
            <div className="font-semibold">{otpError ?? accountsError}</div>
            {credentialsMissing && (
              <div className="text-[11px] text-red-800 dark:text-red-300/90">
                Add <span className="font-mono font-semibold">DERIV_PAT</span> and{' '}
                <span className="font-mono font-semibold">DERIV_APP_ID</span> to your
                deployment Environment Variables / Secrets, then click{' '}
                <strong>Load Accounts</strong>.
              </div>
            )}
            {credentialsRejected && (
              <div className="text-[11px] text-red-800 dark:text-red-300/90">
                Deriv rejected <span className="font-mono font-semibold">DERIV_APP_ID</span>{' '}
                or <span className="font-mono font-semibold">DERIV_PAT</span>. Register a
                Personal Access Token (PAT) application at{' '}
                <span className="font-mono font-semibold">developers.deriv.com</span> with{' '}
                <span className="font-mono">trade</span> &amp;{' '}
                <span className="font-mono">read</span> scopes and update your server secrets.
              </div>
            )}
          </div>
        </div>
      )}

      {!hasLoadedAccounts && !accountsError && !isLoadingAccounts && (
        <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>
            Ready to load your Demo and Real accounts from{' '}
            <span className="font-mono">/api/deriv-accounts</span> and connect via
            one-time OTP WebSocket.
          </span>
        </div>
      )}

      {hasLoadedAccounts && filteredAccounts.length === 0 && !accountsError && (
        <div className="text-[11px] text-amber-800 dark:text-amber-300">
          No {selectedCategory === 'demo' ? 'Demo' : 'Real'} accounts were returned in
          the Deriv response.
        </div>
      )}
    </section>
  );
}
