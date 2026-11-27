import type { PatternAnalysisResult } from '../../types/quant';

interface PatternMonitorPanelProps {
  patterns: PatternAnalysisResult;
}

export function PatternMonitorPanel({ patterns }: PatternMonitorPanelProps) {
  return (
    <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
            Sequential Pattern Monitor
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Consecutive repeats, parity/band streaks, and short sequence clustering across {patterns.sampleSize} ticks.
          </p>
        </div>
        <span className="font-mono tabular-nums text-xs text-slate-800 dark:text-slate-300">
          Imbalance Index: {(patterns.patternRegularityScore * 100).toFixed(0)}%
        </span>
      </div>

      {/* Metric Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
        <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80">
          <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">
            Repeat Rate
          </div>
          <div className="text-lg font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
            {(patterns.consecutiveRepeatRate * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-500">
            {patterns.consecutiveRepeatCount} repeats (exp ~10%)
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80">
          <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">
            Digit Streaks
          </div>
          <div className="text-lg font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
            {patterns.currentRepeatStreak.length}x ({patterns.currentRepeatStreak.digit ?? '—'})
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-500">
            Longest: {patterns.longestRepeatStreak.length}x ({patterns.longestRepeatStreak.digit ?? '—'})
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80">
          <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">
            Odd / Even Split
          </div>
          <div className="text-lg font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
            {(patterns.oddRatio * 100).toFixed(1)}% / {((1 - patterns.oddRatio) * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-500">
            Streak: {patterns.currentOddEvenStreak.length} {patterns.currentOddEvenStreak.parity ?? '—'}
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80">
          <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400">
            High (5-9) / Low (0-4)
          </div>
          <div className="text-lg font-semibold text-slate-950 dark:text-slate-100 mt-0.5">
            {(patterns.highRatio * 100).toFixed(1)}% / {((1 - patterns.highRatio) * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-500">
            Alternating A-B-A: {patterns.alternatingRunCount}
          </div>
        </div>
      </div>

      {/* Repeated Short Sequence Clusters */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
        <div className="text-xs font-medium text-slate-800 dark:text-slate-300 mb-2">
          Top Repeated 2- & 3-Digit Clusters vs Random Expectation
        </div>
        {patterns.repeatedShortSequences.length === 0 ? (
          <div className="text-xs text-slate-600 dark:text-slate-500">
            No repeated 2- or 3-digit sequences observed yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 font-mono tabular-nums text-xs">
            {patterns.repeatedShortSequences.slice(0, 8).map((seq) => (
              <div
                key={seq.sequence}
                className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/70"
              >
                <span className="text-cyan-800 dark:text-cyan-300 font-semibold">
                  "{seq.sequence}"
                </span>
                <span className="text-slate-800 dark:text-slate-300">
                  {seq.count}x{' '}
                  <span className="text-slate-600 dark:text-slate-500">
                    ({seq.ratio.toFixed(1)}x)
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
