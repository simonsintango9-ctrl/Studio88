import { Wifi, WifiOff, RefreshCw, AlertTriangle } from 'lucide-react';
import type { ConnectionStatus, FeedMode } from '../../types/market';

export type ActiveNavView =
  | 'terminal'
  | 'scanner'
  | 'backtest'
  | 'diagnostics'
  | 'settings';

interface TopBarProps {
  activeView: ActiveNavView;
  onSelectView: (view: ActiveNavView) => void;
  connectionStatus: ConnectionStatus;
  feedMode: FeedMode;
  onToggleConnection: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveNavView; label: string }> = [
  { id: 'terminal', label: 'Terminal' },
  { id: 'scanner', label: 'Scanner' },
  { id: 'backtest', label: 'Backtest' },
  { id: 'diagnostics', label: 'Diagnostics' },
  { id: 'settings', label: 'Settings' },
];

export function TopBar({
  activeView,
  onSelectView,
  connectionStatus,
  feedMode,
  onToggleConnection,
}: TopBarProps) {
  const isLive = feedMode === 'LIVE';
  const isConnected = connectionStatus === 'CONNECTED';
  const isConnecting =
    connectionStatus === 'CONNECTING' || connectionStatus === 'RECONNECTING';

  const statusTextColor = !isLive
    ? 'text-amber-700 dark:text-[#F5B841]'
    : connectionStatus === 'CONNECTED'
      ? 'text-emerald-700 dark:text-emerald-400'
      : connectionStatus === 'ERROR'
        ? 'text-red-700 dark:text-rose-400'
        : isConnecting
          ? 'text-amber-700 dark:text-[#F5B841]'
          : 'text-slate-600 dark:text-slate-400';

  const statusLabel = !isLive ? 'SIMULATION' : connectionStatus;

  return (
    <header className="sticky top-0 z-30 w-full bg-white/95 dark:bg-[#080A0F]/95 backdrop-blur border-b border-slate-300 dark:border-[#232733] transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('terminal')}
          className="font-display text-base sm:text-lg font-extrabold tracking-tight text-amber-700 dark:text-[#F5B841] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
        >
          Studionn88
        </button>

        {/* Zone 2: Navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 h-full"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative h-full px-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center ${
                  active
                    ? 'text-amber-800 dark:text-[#F5B841] font-semibold'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-600 dark:bg-[#F5B841]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action & explicit status */}
        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-mono font-semibold whitespace-nowrap ${statusTextColor}`}
            title={`Public WebSocket feed status: ${statusLabel}`}
          >
            {connectionStatus === 'ERROR' ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : isConnecting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : isConnected || !isLive ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span>{statusLabel}</span>
          </span>

          <button
            type="button"
            onClick={onToggleConnection}
            disabled={!isLive}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              isConnected
                ? 'bg-slate-200 dark:bg-[#171B24] text-slate-900 dark:text-slate-200 border border-slate-400 dark:border-[#2C3242] hover:bg-slate-300 dark:hover:bg-[#1F2430]'
                : 'bg-amber-600 dark:bg-[#F5B841] text-white dark:text-[#080A0F] hover:bg-amber-700 dark:hover:bg-[#E5A93B]'
            }`}
          >
            {isConnected || isConnecting ? 'Disconnect' : 'Connect Public WS'}
          </button>
        </div>
      </div>

      {/* Mobile Nav Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="flex md:hidden items-center gap-1 px-4 pb-2 overflow-x-auto border-t border-slate-200 dark:border-[#1B1F2A]"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-amber-600 dark:bg-[#F5B841]/15 text-white dark:text-[#F5B841] border border-amber-700 dark:border-[#F5B841]/40'
                  : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
