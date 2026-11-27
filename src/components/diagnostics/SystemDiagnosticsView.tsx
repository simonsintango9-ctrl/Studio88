import { Trash2 } from 'lucide-react';
import { useMarketStore } from '../../stores/useMarketStore';
import type { TickRecord } from '../../types/market';
import { formatAgeMs, formatTimeUtc } from '../../utils/formatters';

const EMPTY_TICKS: TickRecord[] = [];

export function SystemDiagnosticsView() {
  const diagnostics = useMarketStore((s) => s.diagnostics);
  const subscriptions = useMarketStore((s) => s.subscriptions);
  const feedMode = useMarketStore((s) => s.feedMode);
  const selectedSymbol = useMarketStore((s) => s.selectedSymbol);
  const liveTicks = useMarketStore((s) => s.liveTicksBySymbol[s.selectedSymbol]);
  const simTicks = useMarketStore((s) => s.simTicksBySymbol[s.selectedSymbol]);
  const clearActiveBuffer = useMarketStore((s) => s.clearActiveBuffer);

  const activeTicks =
    feedMode === 'LIVE' ? liveTicks ?? EMPTY_TICKS : simTicks ?? EMPTY_TICKS;

  return (
    <div className="space-y-6">
      {/* Connection & Telemetry Summary */}
      <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
              WebSocket & Engine Diagnostics
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono">
              Endpoint: {diagnostics.endpointUrl}
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-cyan-800 dark:text-cyan-300">
            Adapter: {diagnostics.adapter} · Feed: {feedMode}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-slate-600 dark:text-slate-400 text-[11px]">Connection State</div>
            <div className="text-sm font-semibold text-slate-950 dark:text-slate-100 mt-1">
              {diagnostics.status}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500 mt-0.5">
              Reconnects: {diagnostics.reconnectAttempt}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-slate-600 dark:text-slate-400 text-[11px]">Ping / Pong RTT</div>
            <div className="text-sm font-semibold text-slate-950 dark:text-slate-100 mt-1">
              {diagnostics.latencyMs !== null ? `${diagnostics.latencyMs} ms` : '—'}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500 mt-0.5">
              Heartbeat: {formatAgeMs(diagnostics.lastHeartbeatAt)}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-slate-600 dark:text-slate-400 text-[11px]">Messages (RX / Rejected)</div>
            <div className="text-sm font-semibold text-slate-950 dark:text-slate-100 mt-1">
              {diagnostics.messagesReceived} /{' '}
              <span className="text-amber-700 dark:text-amber-300">{diagnostics.messagesRejected}</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500 mt-0.5">
              Last Msg: {formatAgeMs(diagnostics.lastMessageAt)}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            <div className="font-sans text-slate-600 dark:text-slate-400 text-[11px]">Tick Integrity Counters</div>
            <div className="text-sm font-semibold text-slate-950 dark:text-slate-100 mt-1">
              Dup: {diagnostics.duplicateTicksDropped} · Inv: {diagnostics.invalidTicksRejected}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-500 mt-0.5">
              Out-of-order sorted: {diagnostics.outOfOrderTicksHandled}
            </div>
          </div>
        </div>
      </section>

      {/* Active Subscriptions Table */}
      <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
          Active WebSocket Subscriptions ({subscriptions.length})
        </h3>
        {subscriptions.length === 0 ? (
          <div className="text-xs text-slate-600 dark:text-slate-500">
            No active live WebSocket subscriptions.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
              <thead>
                <tr className="text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
                  <th className="py-2 pr-3 font-sans font-medium">Symbol</th>
                  <th className="py-2 px-2 font-sans font-medium">Subscription ID</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Req ID</th>
                  <th className="py-2 px-2 text-right font-sans font-medium">Last Tick</th>
                  <th className="py-2 pl-2 text-right font-sans font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50 text-slate-800 dark:text-slate-300">
                {subscriptions.map((sub) => (
                  <tr key={sub.symbol}>
                    <td className="py-2 pr-3 font-semibold text-cyan-800 dark:text-cyan-300">{sub.symbol}</td>
                    <td className="py-2 px-2 text-slate-600 dark:text-slate-400">{sub.id || 'Pending…'}</td>
                    <td className="py-2 px-2 text-right">{sub.reqId}</td>
                    <td className="py-2 px-2 text-right">
                      {formatAgeMs(sub.lastTickAt)}
                    </td>
                    <td className="py-2 pl-2 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {sub.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Tick Buffer Inspector */}
      <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
            Recent Tick Buffer — {selectedSymbol} ({activeTicks.length} buffered)
          </h3>
          <button
            type="button"
            onClick={clearActiveBuffer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Buffer
          </button>
        </div>

        <div className="overflow-x-auto max-h-64 overflow-y-auto">
          <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
            <thead className="sticky top-0 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3 font-sans font-medium">Epoch Time</th>
                <th className="py-2 px-2 text-right font-sans font-medium">Formatted Quote</th>
                <th className="py-2 px-2 text-right font-sans font-medium">Precision</th>
                <th className="py-2 px-2 text-right font-sans font-medium">Last Digit</th>
                <th className="py-2 pl-2 text-right font-sans font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50 text-slate-800 dark:text-slate-300">
              {activeTicks
                .slice(-25)
                .reverse()
                .map((t) => (
                  <tr key={t.id}>
                    <td className="py-1.5 pr-3">{formatTimeUtc(t.epoch, false)}</td>
                    <td className="py-1.5 px-2 text-right">{t.rawQuote}</td>
                    <td className="py-1.5 px-2 text-right">
                      {t.decimalPlaces !== null ? `${t.decimalPlaces} dp` : 'N/A'}
                    </td>
                    <td className="py-1.5 px-2 text-right font-semibold text-cyan-800 dark:text-cyan-300">
                      {t.lastDigit ?? '—'}
                    </td>
                    <td className="py-1.5 pl-2 text-right text-[11px]">
                      {t.precisionStatus}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Error Log */}
      <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
          Connection & Validation Error Log ({diagnostics.errors.length})
        </h3>
        {diagnostics.errors.length === 0 ? (
          <div className="text-xs text-slate-600 dark:text-slate-500">No connection or validation errors recorded.</div>
        ) : (
          <div className="space-y-2 text-xs font-mono">
            {diagnostics.errors.map((err) => (
              <div
                key={err.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3 py-2 rounded bg-red-50 dark:bg-[#080C16] border border-red-400 dark:border-red-500/20 text-slate-900 dark:text-slate-300"
              >
                <span>
                  <strong className="text-red-700 dark:text-red-400">[{err.code}]</strong> {err.message}
                </span>
                <span className="text-slate-600 dark:text-slate-500 shrink-0">
                  {formatTimeUtc(err.timestamp, true)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
