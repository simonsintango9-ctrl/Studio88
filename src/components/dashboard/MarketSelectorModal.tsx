import { useMemo, useState } from 'react';
import { Search, X, RefreshCw } from 'lucide-react';
import {
  PREFERRED_STANDARD_VOLATILITY,
  PREFERRED_VOLATILITY_1S,
} from '../../config/markets';
import type { MarketSymbol } from '../../types/market';

interface MarketSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  symbols: MarketSymbol[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onRefreshSymbols: () => void;
}

export function MarketSelectorModal({
  isOpen,
  onClose,
  symbols,
  selectedSymbol,
  onSelectSymbol,
  onRefreshSymbols,
}: MarketSelectorModalProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const s of symbols) set.add(s.market);
    return ['ALL', ...Array.from(set).sort()];
  }, [symbols]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return symbols.filter((s) => {
      if (categoryFilter !== 'ALL' && s.market !== categoryFilter) return false;
      if (!q) return true;
      return (
        s.symbol.toLowerCase().includes(q) ||
        s.displayName.toLowerCase().includes(q) ||
        s.submarket.toLowerCase().includes(q)
      );
    });
  }, [symbols, query, categoryFilter]);

  if (!isOpen) return null;

  const findSymbolObj = (sym: string) => symbols.find((s) => s.symbol === sym);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select Deriv Market"
    >
      <div className="w-full max-w-3xl rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0D1322] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
              Dynamic Market Discovery
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {symbols.length} active symbols discovered from endpoint
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshSymbols}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-400 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close market selector"
              className="p-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Preferred Quick Picks */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#090E1A] space-y-2.5">
          <div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-400 mb-1.5">
              Volatility 1-Second (Preferred)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PREFERRED_VOLATILITY_1S.map((sym) => {
                const active = selectedSymbol === sym;
                const available = Boolean(findSymbolObj(sym)) || symbols.length === 0;
                return (
                  <button
                    key={sym}
                    type="button"
                    disabled={!available}
                    onClick={() => {
                      onSelectSymbol(sym);
                      onClose();
                    }}
                    className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'bg-cyan-700 text-white border-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-500/50 dark:text-cyan-300 font-semibold'
                        : 'bg-white dark:bg-[#0D1322] border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:border-slate-500 dark:hover:border-slate-600'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-400 mb-1.5">
              Standard Volatility (Preferred)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PREFERRED_STANDARD_VOLATILITY.map((sym) => {
                const active = selectedSymbol === sym;
                const available = Boolean(findSymbolObj(sym)) || symbols.length === 0;
                return (
                  <button
                    key={sym}
                    type="button"
                    disabled={!available}
                    onClick={() => {
                      onSelectSymbol(sym);
                      onClose();
                    }}
                    className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'bg-cyan-700 text-white border-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-500/50 dark:text-cyan-300 font-semibold'
                        : 'bg-white dark:bg-[#0D1322] border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:border-slate-500 dark:hover:border-slate-600'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search symbol or market name (e.g. R_100, 1HZ, EURUSD)..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-md bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-700 dark:focus:border-cyan-500/60"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-md bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-200 focus:outline-none focus:border-cyan-700 dark:focus:border-cyan-500/60"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>

        {/* Discovered Symbols Table */}
        <div className="overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-600 dark:text-slate-400">
              {symbols.length === 0
                ? 'Connect to Deriv public feed or enter Simulation Mode to discover supported symbols.'
                : 'No symbols matched your search filter.'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-100 dark:bg-[#090E1A] text-xs text-slate-700 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Symbol</th>
                  <th className="py-2.5 px-3 font-medium">Market Name</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium text-right">Precision</th>
                  <th className="py-2.5 px-5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60 text-xs">
                {filtered.map((s) => {
                  const isSelected = s.symbol === selectedSymbol;
                  return (
                    <tr
                      key={s.symbol}
                      onClick={() => {
                        onSelectSymbol(s.symbol);
                        onClose();
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-cyan-100 dark:bg-cyan-500/10 text-cyan-950 dark:text-cyan-200'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/40 text-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <td className="py-2.5 px-5 font-mono font-semibold">
                        {s.symbol}
                      </td>
                      <td className="py-2.5 px-3">{s.displayName}</td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                        {s.market} / {s.submarket || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {s.decimalPlaces !== null ? `${s.decimalPlaces} dp` : 'N/A'}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono font-semibold">
                        {s.isTradingSuspended ? (
                          <span className="text-red-700 dark:text-red-400">SUSPENDED</span>
                        ) : s.exchangeIsOpen ? (
                          <span className="text-emerald-700 dark:text-emerald-400">OPEN</span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">CLOSED</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
