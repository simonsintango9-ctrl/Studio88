import { useState } from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { DIGITS, type Digit, type MarkovAnalysisResult, type MarkovTransitionCell } from '../../types/quant';

interface MarkovHeatmapProps {
  markov: MarkovAnalysisResult;
  latestDigit: Digit | null;
}

export function MarkovHeatmap({ markov, latestDigit }: MarkovHeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<MarkovTransitionCell | null>(null);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const isDark = themeMode === 'deep-space';

  const cellBgColor = (cell: MarkovTransitionCell): string => {
    if (isDark) {
      if (cell.rowSampleSize === 0) return 'rgba(15, 23, 42, 0.7)';
      if (cell.probability >= 0.2) return 'rgba(16, 185, 129, 0.45)';
      if (cell.probability >= 0.14) return 'rgba(6, 182, 212, 0.35)';
      if (cell.probability >= 0.08) return 'rgba(51, 65, 85, 0.55)';
      if (cell.probability > 0) return 'rgba(30, 41, 59, 0.5)';
      return 'rgba(15, 23, 42, 0.85)';
    }
    if (cell.rowSampleSize === 0) return 'rgba(226, 232, 240, 0.85)';
    if (cell.probability >= 0.2) return 'rgba(16, 185, 129, 0.38)';
    if (cell.probability >= 0.14) return 'rgba(6, 182, 212, 0.30)';
    if (cell.probability >= 0.08) return 'rgba(203, 213, 225, 0.85)';
    if (cell.probability > 0) return 'rgba(241, 245, 249, 0.95)';
    return 'rgba(226, 232, 240, 0.65)';
  };

  return (
    <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
            Markov 10×10 Transition Matrix
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            Transitions: {markov.transitionCount} · Cramér’s V: {markov.cramersV.toFixed(3)} · Consistency:{' '}
            {(markov.multiWindowConsistency * 100).toFixed(0)}%
          </p>
        </div>
        <span
          className={`text-xs font-mono font-semibold ${
            markov.isSufficient
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-amber-700 dark:text-amber-300'
          }`}
        >
          {markov.isSufficient
            ? 'SUFFICIENT SAMPLE (>=200)'
            : `SPARSE MATRIX (${markov.transitionCount}/200)`}
        </span>
      </div>

      {/* Interactive Cell Readout */}
      <div className="h-7 flex items-center text-xs font-mono tabular-nums text-slate-800 dark:text-slate-300 bg-slate-100 dark:bg-[#080C16] px-3 rounded-md border border-slate-300 dark:border-slate-800">
        {hoveredCell ? (
          <span>
            Transition{' '}
            <strong className="text-cyan-800 dark:text-cyan-300">
              {hoveredCell.from} &rarr; {hoveredCell.to}
            </strong>
            : {(hoveredCell.probability * 100).toFixed(1)}% ({hoveredCell.count}/
            {hoveredCell.rowSampleSize} · Lift {hoveredCell.lift.toFixed(2)}x vs 10%)
          </span>
        ) : (
          <span className="text-slate-600 dark:text-slate-500">
            Hover any cell (Row = Current Digit, Column = Next Digit) to inspect conditional probability.
          </span>
        )}
      </div>

      {/* 10x10 Grid */}
      <div className="overflow-x-auto">
        <div className="min-w-[520px]">
          <div className="grid grid-cols-11 gap-1 text-[11px] font-mono tabular-nums mb-1">
            <div className="text-slate-600 dark:text-slate-500 text-center py-1">
              From\To
            </div>
            {DIGITS.map((to) => (
              <div
                key={to}
                className="text-center font-semibold text-slate-800 dark:text-slate-300 py-1"
              >
                {to}
              </div>
            ))}
          </div>

          <div className="space-y-1">
            {markov.matrix.map((row, rIdx) => {
              const isLatestRow = latestDigit === rIdx;
              return (
                <div
                  key={rIdx}
                  className={`grid grid-cols-11 gap-1 text-[11px] font-mono tabular-nums ${
                    isLatestRow ? 'ring-1 ring-cyan-600 dark:ring-cyan-500/40 rounded' : ''
                  }`}
                >
                  <div
                    className={`flex items-center justify-center font-semibold py-1.5 rounded ${
                      isLatestRow
                        ? 'text-cyan-900 dark:text-cyan-300 bg-cyan-100 dark:bg-cyan-500/10'
                        : 'text-slate-800 dark:text-slate-300'
                    }`}
                    title={`Row sample size: ${markov.rowSampleSufficiency[rIdx]}`}
                  >
                    {rIdx}
                    {isLatestRow && <span className="ml-0.5 text-[9px]">*</span>}
                  </div>
                  {row.map((cell) => (
                    <div
                      key={`${cell.from}-${cell.to}`}
                      onMouseEnter={() => setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                      style={{ backgroundColor: cellBgColor(cell) }}
                      className="py-1.5 text-center rounded text-slate-950 dark:text-slate-100 font-medium cursor-default border border-slate-300 dark:border-slate-800/40 hover:border-cyan-700 dark:hover:border-cyan-400/70 transition-colors"
                    >
                      {cell.rowSampleSize > 0
                        ? `${(cell.probability * 100).toFixed(0)}%`
                        : '—'}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top & Rare Transitions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 text-xs">
        <div>
          <div className="font-medium text-slate-800 dark:text-slate-300 mb-2">
            Most Frequent Transitions (n_row &ge; 3)
          </div>
          {markov.topTransitions.length === 0 ? (
            <div className="text-slate-600 dark:text-slate-500">
              Insufficient row transitions.
            </div>
          ) : (
            <div className="space-y-1 font-mono tabular-nums">
              {markov.topTransitions.slice(0, 5).map((t) => (
                <div
                  key={`${t.from}-${t.to}`}
                  className="flex items-center justify-between text-slate-800 dark:text-slate-300"
                >
                  <span>
                    {t.from} &rarr; {t.to}
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    {(t.probability * 100).toFixed(1)}% ({t.count}/{t.rowSampleSize})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="font-medium text-slate-800 dark:text-slate-300 mb-2">
            Least Frequent Transitions (n_row &ge; 3)
          </div>
          {markov.rareTransitions.length === 0 ? (
            <div className="text-slate-600 dark:text-slate-500">
              Insufficient row transitions.
            </div>
          ) : (
            <div className="space-y-1 font-mono tabular-nums">
              {markov.rareTransitions.slice(0, 5).map((t) => (
                <div
                  key={`${t.from}-${t.to}`}
                  className="flex items-center justify-between text-slate-800 dark:text-slate-300"
                >
                  <span>
                    {t.from} &rarr; {t.to}
                  </span>
                  <span className="text-cyan-800 dark:text-cyan-300 font-semibold">
                    {(t.probability * 100).toFixed(1)}% ({t.count}/{t.rowSampleSize})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
