import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { AnalyticalSignal } from '../../types/quant';
import { formatCI, formatPercent, formatTimeUtc } from '../../utils/formatters';

interface SignalCardProps {
  signal: AnalyticalSignal;
}

export function SignalCard({ signal }: SignalCardProps) {
  const scoreColor =
    signal.evidenceClass === 'STRONG_EVIDENCE'
      ? 'text-emerald-700 dark:text-emerald-400'
      : signal.evidenceClass === 'MODERATE_EVIDENCE'
        ? 'text-cyan-800 dark:text-cyan-300'
        : signal.evidenceClass === 'WEAK_EVIDENCE'
          ? 'text-amber-700 dark:text-amber-300'
          : 'text-slate-600 dark:text-slate-400';

  if (!signal.hasSignal) {
    return (
      <div className="rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-[#080C16] p-5 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-200">
              NO SIGNAL
            </span>
            <span className="text-xs text-slate-500">·</span>
            <span className="text-xs text-slate-600 dark:text-slate-400">
              {signal.symbol} · {signal.mode}
            </span>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
            Score: {signal.analyticalScore.toFixed(1)}/100
          </span>
        </div>

        <p className="text-xs text-slate-800 dark:text-slate-300 leading-relaxed">
          {signal.noSignalReason}
        </p>

        {signal.riskWarnings.length > 0 && (
          <div className="pt-2 border-t border-slate-300 dark:border-slate-800/80 text-[11px] text-slate-700 dark:text-slate-400 space-y-1">
            {signal.riskWarnings.map((w, idx) => (
              <div key={idx}>• {w}</div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const breakdownItems = signal.breakdown
    ? [
        { label: 'Historical Frequency (20%)', val: signal.breakdown.historicalFrequencyScore },
        { label: 'Markov Transition (20%)', val: signal.breakdown.markovTransitionScore },
        { label: 'Multi-Window Consistency (15%)', val: signal.breakdown.multiWindowConsistencyScore },
        { label: 'Sequential Patterns (10%)', val: signal.breakdown.sequentialPatternScore },
        { label: 'Statistical Reliability (20%)', val: signal.breakdown.statisticalReliabilityScore },
        { label: 'Data Quality & Stability (15%)', val: signal.breakdown.dataQualityScore },
      ]
    : [];

  return (
    <div className="rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-[#080C16] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <CheckCircle2 className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
            <span className="font-mono text-slate-900 dark:text-slate-200 font-semibold">
              {signal.symbol}
            </span>
            <span aria-hidden="true">·</span>
            <span>{signal.source === 'SIMULATION' ? 'SIMULATION' : 'LIVE DATA'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">n={signal.sampleSize}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatTimeUtc(signal.timestamp, true)}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-3">
            <span className="font-display text-xl font-bold text-slate-950 dark:text-slate-100">
              {signal.mode} — Digit {signal.targetDigit}
            </span>
            <span className={`text-xs font-semibold ${scoreColor}`}>
              {signal.evidenceLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-5 shrink-0 font-mono tabular-nums">
          <div className="text-right">
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              Evidence Score
            </div>
            <div className={`text-2xl font-bold ${scoreColor}`}>
              {signal.analyticalScore.toFixed(1)}
              <span className="text-xs font-normal text-slate-600 dark:text-slate-500">
                /100
              </span>
            </div>
          </div>
          <div className="h-9 w-px bg-slate-300 dark:bg-slate-800" />
          <div className="text-right">
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              Est. Probability
            </div>
            <div className="text-lg font-semibold text-slate-950 dark:text-slate-100">
              {formatPercent(signal.estimatedProbability, 2)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              95% CI {formatCI(signal.confidenceInterval)}
            </div>
          </div>
        </div>
      </div>

      {/* Component Score Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2.5 pt-3 border-t border-slate-300 dark:border-slate-800/80">
        {breakdownItems.map((item) => (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-700 dark:text-slate-400">{item.label}</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-200">
                {item.val.toFixed(0)}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-300 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-cyan-700 dark:bg-cyan-400/80 rounded-full"
                style={{ width: `${Math.min(100, Math.max(0, item.val))}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Supporting Evidence & Risk Warnings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-300 dark:border-slate-800/80 text-xs">
        <div className="space-y-1.5">
          <div className="font-semibold text-slate-900 dark:text-slate-200">
            Supporting Evidence
          </div>
          <ul className="space-y-1 text-slate-700 dark:text-slate-400">
            {signal.supportingEvidence.map((ev, i) => (
              <li key={i}>• {ev}</li>
            ))}
          </ul>
        </div>
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
            <ShieldAlert className="w-3.5 h-3.5" />
            Risk & Statistical Warnings
          </div>
          <ul className="space-y-1 text-slate-700 dark:text-slate-400">
            {signal.riskWarnings.map((rw, i) => (
              <li key={i}>• {rw}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
