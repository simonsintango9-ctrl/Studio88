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
    channels,
    isLoadingAccounts,
    hasLoadedAccounts,
    accountsError,
    credentialsMissing,
    credentialsRejected,
    otpError,
    loadAccounts,
    selectCategory,
    selectAccountId,
    connectCategorySocket,
    connectBothAccountSockets,
    disconnectCategorySocket,
  } = useAccountStore();

  const demoAccounts = accounts.filter((a) => a.category === 'demo');
  const realAccounts = accounts.filter((a) => a.category === 'real');
  const filteredAccounts =
    selectedCategory === 'demo' ? demoAccounts : realAccounts;
  const activeAccount =
    accounts.find((a) => a.accountId === selectedAccountId) ?? null;

  const activeChannel = channels[selectedCategory];
  const demoChannel = channels.demo;
  const realChannel = channels.real;

  const isActiveConnected = activeChannel.status === 'OPEN';
  const isActiveConnecting = activeChannel.status === 'CONNECTING';
  const displayedBalance =
    isActiveConnected && activeChannel.balance !== null
      ? activeChannel.balance.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : activeAccount?.balance ?? '—';
  const displayedCurrency =
    isActiveConnected && activeChannel.currency
      ? activeChannel.currency
      : activeAccount?.currency ?? '';

  return (
    <section
      aria-label="Deriv Account WebSockets"
      className="rounded-xl border border-slate-300 dark:border-[#1E2A4A] bg-white dark:bg-[#0D1528] px-4 py-3 space-y-2.5"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Left: Account Loader, Demo/Real Switcher & Account ID */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 mr-1">
            <KeyRound className="w-3.5 h-3.5 text-[#E11D2E] dark:text-rose-400" />
            <span>Deriv Accounts</span>
          </div>

          <button
            type="button"
            onClick={() => loadAccounts({ autoConnect: true })}
            disabled={isLoadingAccounts}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 dark:bg-[#15203B] border border-slate-300 dark:border-[#26355C] text-xs font-medium text-slate-900 dark:text-slate-200 hover:border-[#E11D2E] dark:hover:border-rose-500 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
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

          <div
            role="group"
            aria-label="Account type selector"
            className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#080D1B] border border-slate-300 dark:border-[#1E2A4A]"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === 'demo'}
              onClick={() => selectCategory('demo')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCategory === 'demo'
                  ? 'bg-amber-600 text-white dark:bg-amber-500/25 dark:text-amber-300 font-semibold'
                  : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
              }`}
            >
              Demo Account{hasLoadedAccounts ? ` (${demoAccounts.length})` : ''}
            </button>
            <button
              type="button"
              aria-pressed={selectedCategory === 'real'}
              onClick={() => selectCategory('real')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCategory === 'real'
                  ? 'bg-[#E11D2E] text-white font-semibold'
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
              className="px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-[#080D1B] border border-slate-300 dark:border-[#1E2A4A] text-xs font-mono text-slate-950 dark:text-slate-100"
            >
              {filteredAccounts.map((acct) => (
                <option key={acct.accountId} value={acct.accountId}>
                  {acct.accountId} ({acct.accountType} · {acct.currency})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Right: Dual Demo WS & Real WS Status + Live Balance + Connect Action */}
        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2.5">
          {/* Dual WebSocket Channel Indicators (Demo WS & Real WS) */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300">
            <span>
              Demo WS:{' '}
              <strong
                className={
                  demoChannel.status === 'OPEN'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : demoChannel.status === 'ERROR'
                      ? 'text-red-700 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-400'
                }
              >
                {demoChannel.status}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
              ·
            </span>
            <span>
              Real WS:{' '}
              <strong
                className={
                  realChannel.status === 'OPEN'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : realChannel.status === 'ERROR'
                      ? 'text-red-700 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-400'
                }
              >
                {realChannel.status}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-100 dark:bg-[#080D1B] border border-slate-300 dark:border-[#1E2A4A] font-mono tabular-nums text-xs">
            <Wallet className="w-3.5 h-3.5 text-[#E11D2E] dark:text-rose-400 shrink-0" />
            <span className="font-sans text-slate-600 dark:text-slate-400">
              {selectedCategory === 'real' ? 'Real Balance:' : 'Demo Balance:'}
            </span>
            <span className="font-bold text-[#E11D2E] dark:text-rose-400">
              {displayedBalance}
              {displayedCurrency && displayedCurrency !== '—'
                ? ` ${displayedCurrency}`
                : ''}
            </span>
          </div>

          {demoAccounts.length > 0 && realAccounts.length > 0 && (
            <button
              type="button"
              onClick={() => connectBothAccountSockets()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-[#15203B] border border-slate-300 dark:border-[#26355C] text-xs font-medium text-slate-900 dark:text-slate-200 hover:border-[#E11D2E] cursor-pointer whitespace-nowrap shrink-0"
            >
              Connect Both WS
            </button>
          )}

          {isActiveConnected ? (
            <button
              type="button"
              onClick={() => disconnectCategorySocket(selectedCategory)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-200 dark:bg-[#15203B] text-slate-900 dark:text-slate-200 border border-slate-400 dark:border-[#26355C] text-xs font-semibold hover:bg-slate-300 dark:hover:bg-[#1D2B4F] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>Disconnect {selectedCategory === 'real' ? 'Real' : 'Demo'} WS</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!selectedAccountId || isActiveConnecting}
              onClick={() =>
                connectCategorySocket(selectedCategory, selectedAccountId)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#E11D2E] hover:bg-[#BE123C] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>
                {isActiveConnecting
                  ? `Connecting ${selectedCategory === 'real' ? 'Real' : 'Demo'}…`
                  : `Connect ${selectedCategory === 'real' ? 'Real' : 'Demo'} WS`}
              </span>
            </button>
          )}
        </div>
      </div>

      {(accountsError || otpError) && (
        <div
          role="alert"
          className="rounded-md border border-red-400 dark:border-rose-500/35 bg-red-100 dark:bg-rose-500/10 px-3 py-2 text-xs text-red-900 dark:text-rose-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700 dark:text-rose-300" />
          <div className="space-y-0.5">
            <div className="font-semibold">{otpError ?? accountsError}</div>
            {credentialsMissing && (
              <div className="text-[11px] text-red-800 dark:text-rose-300/90">
                Add <span className="font-mono font-semibold">DERIV_PAT</span> and{' '}
                <span className="font-mono font-semibold">DERIV_APP_ID</span> to your
                deployment Environment Variables / Secrets, then click{' '}
                <strong>Load Accounts</strong>.
              </div>
            )}
            {credentialsRejected && (
              <div className="text-[11px] text-red-800 dark:text-rose-300/90">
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
            Supports dedicated <span className="font-mono">/ws/real</span> &amp;{' '}
            <span className="font-mono">/ws/demo</span> authenticated WebSocket channels via{' '}
            <span className="font-mono">/api/deriv-otp</span>.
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
