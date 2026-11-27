import { DIGITS, type AnalyticalSignal, type Digit, type SignalMode, type SignalSensitivity } from '../../types/quant';
import { formatCI, formatPercent } from '../../utils/formatters';
import { SignalCard } from './SignalCard';

interface MatchesDiffersWorkbenchProps {
  mode: SignalMode;
  onChangeMode: (mode: SignalMode) => void;
  targetDigit: Digit | 'AUTO_BEST';
  onChangeTargetDigit: (d: Digit | 'AUTO_BEST') => void;
  sensitivity: SignalSensitivity;
  onChangeSensitivity: (s: SignalSensitivity) => void;
  signal: AnalyticalSignal;
}

export function MatchesDiffersWorkbench({
  mode,
  onChangeMode,
  targetDigit,
  onChangeTargetDigit,
  sensitivity,
  onChangeSensitivity,
  signal,
}: MatchesDiffersWorkbenchProps) {
  return (
    <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
            Matches & Differs Analytical Intelligence
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Evaluates historical digit occurrence ({mode === 'MATCHES' ? '10.0%' : '90.0%'} uniform baseline), Markov transitions, and Wilson confidence intervals.
          </p>
        </div>

        {/* Mode & Sensitivity Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800">
            {(['DIFFERS', 'MATCHES'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeMode(m)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === m
                    ? 'bg-cyan-700 text-white dark:bg-cyan-500/20 dark:text-cyan-300'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <select
            aria-label="Analysis sensitivity"
            value={sensitivity}
            onChange={(e) => onChangeSensitivity(e.target.value as SignalSensitivity)}
            className="px-3 py-1.5 text-xs rounded-md bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-200 focus:outline-none focus:border-cyan-700 dark:focus:border-cyan-500/60"
          >
            <option value="conservative">Conservative</option>
            <option value="balanced">Balanced</option>
            <option value="sensitive">Sensitive</option>
          </select>
        </div>
      </div>

      {/* Target Digit Selector */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-slate-700 dark:text-slate-400 mr-2">
          Target Digit:
        </span>
        <button
          type="button"
          onClick={() => onChangeTargetDigit('AUTO_BEST')}
          className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
            targetDigit === 'AUTO_BEST'
              ? 'bg-cyan-700 text-white border-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-500/50 dark:text-cyan-300'
              : 'bg-slate-100 dark:bg-[#080C16] border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
          }`}
        >
          Auto Rank
        </button>
        {DIGITS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onChangeTargetDigit(d)}
            className={`w-8 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
              targetDigit === d
                ? 'bg-cyan-700 text-white border-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-500/50 dark:text-cyan-300 font-semibold'
                : 'bg-slate-100 dark:bg-[#080C16] border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      {/* Primary Signal Output */}
      <SignalCard signal={signal} />

      {/* Candidate Ranking Table */}
      <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800/80 pt-4">
        <div className="text-xs font-medium text-slate-800 dark:text-slate-300 mb-2">
          All Candidate Digits (0–9) Ranked by Analytical Evidence Score
        </div>
        <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
          <thead>
            <tr className="text-slate-600 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
              <th className="py-2 pr-3 font-sans font-medium">Digit</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Obs Matches</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Obs Differs</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Est. Prob</th>
              <th className="py-2 px-2 text-right font-sans font-medium">95% CI</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Cond. Markov</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Consistency</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Score</th>
              <th className="py-2 pl-2 text-right font-sans font-medium">Classification</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
            {signal.candidates.map((c) => {
              const isSelected = signal.targetDigit === c.digit;
              return (
                <tr
                  key={c.digit}
                  onClick={() => onChangeTargetDigit(c.digit)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-cyan-100/70 dark:bg-cyan-500/10'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/30'
                  }`}
                >
                  <td className="py-2 pr-3 font-semibold text-slate-950 dark:text-slate-100">
                    Digit {c.digit}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                    {formatPercent(c.observedMatchesFreq, 1)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                    {formatPercent(c.observedDiffersFreq, 1)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-950 dark:text-slate-100 font-semibold">
                    {formatPercent(c.estimatedProbability, 2)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-600 dark:text-slate-400">
                    {formatCI(c.confidenceInterval)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                    {c.conditionalTransitionProb !== null
                      ? `${formatPercent(c.conditionalTransitionProb, 1)} (${c.conditionalRowSampleSize})`
                      : '—'}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-300">
                    {(c.historicalConsistency * 100).toFixed(0)}%
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-cyan-800 dark:text-cyan-300">
                    {c.analyticalScore.toFixed(1)}
                  </td>
                  <td className="py-2 pl-2 text-right font-sans text-[11px] text-slate-700 dark:text-slate-300">
                    {c.evidenceClass.replace(/_/g, ' ')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
