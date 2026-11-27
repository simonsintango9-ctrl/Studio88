import { Flame, Snowflake, Clock } from 'lucide-react';
import type { FrequencyAnalysisResult } from '../../types/quant';

interface DigitIntelligencePanelProps {
  frequency: FrequencyAnalysisResult;
}

export function DigitIntelligencePanel({ frequency }: DigitIntelligencePanelProps) {
  const hotDigits = frequency.digits.filter((d) => d.classification === 'HOT');
  const coldDigits = frequency.digits.filter((d) => d.classification === 'COLD');
  const overdueDigits = frequency.digits.filter((d) => d.classification === 'OVERDUE');

  const top3Freq = frequency.mostFrequent;
  const low3Freq = frequency.leastFrequent;
  const top3Overdue = frequency.longestOverdue;

  return (
    <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
          Hot, Cold & Overdue Digit Intelligence
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
          Empirical classifications within the {frequency.actualCount}-tick window. Overdue absence does not increase future probability.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
        {/* Hot Digits */}
        <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Flame className="w-3.5 h-3.5" />
              Hot Digits (z &ge; +1.45)
            </span>
            <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
              {hotDigits.length} flagged
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            {(hotDigits.length > 0 ? hotDigits : top3Freq).map((d) => (
              <div
                key={d.digit}
                className="flex items-center justify-between font-mono tabular-nums"
              >
                <span className="text-slate-900 dark:text-slate-200 font-semibold">
                  Digit {d.digit}
                  {hotDigits.length === 0 && (
                    <span className="ml-1.5 font-sans font-normal text-slate-600 dark:text-slate-500">
                      (Top rank)
                    </span>
                  )}
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {d.percentage.toFixed(1)}% ({d.count}x)
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-700 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-300 dark:border-slate-800/80">
            {hotDigits.length > 0
              ? hotDigits[0].classificationEvidence
              : 'No digit exceeds z >= +1.45 threshold; showing highest observed frequencies.'}
          </p>
        </div>

        {/* Cold Digits */}
        <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-800 dark:text-cyan-400">
              <Snowflake className="w-3.5 h-3.5" />
              Cold Digits (z &le; -1.45)
            </span>
            <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
              {coldDigits.length} flagged
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            {(coldDigits.length > 0 ? coldDigits : low3Freq).map((d) => (
              <div
                key={d.digit}
                className="flex items-center justify-between font-mono tabular-nums"
              >
                <span className="text-slate-900 dark:text-slate-200 font-semibold">
                  Digit {d.digit}
                  {coldDigits.length === 0 && (
                    <span className="ml-1.5 font-sans font-normal text-slate-600 dark:text-slate-500">
                      (Low rank)
                    </span>
                  )}
                </span>
                <span className="text-cyan-800 dark:text-cyan-400 font-semibold">
                  {d.percentage.toFixed(1)}% ({d.count}x)
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-700 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-300 dark:border-slate-800/80">
            {coldDigits.length > 0
              ? coldDigits[0].classificationEvidence
              : 'No digit falls below z <= -1.45 threshold; showing lowest observed frequencies.'}
          </p>
        </div>

        {/* Overdue Digits */}
        <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Clock className="w-3.5 h-3.5" />
              Overdue / Gap Leaders
            </span>
            <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
              {overdueDigits.length} flagged
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            {(overdueDigits.length > 0 ? overdueDigits : top3Overdue).map((d) => (
              <div
                key={d.digit}
                className="flex items-center justify-between font-mono tabular-nums"
              >
                <span className="text-slate-900 dark:text-slate-200 font-semibold">
                  Digit {d.digit}
                </span>
                <span className="text-amber-700 dark:text-amber-300 font-semibold">
                  {d.ticksSinceLast} ticks ago
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-700 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-300 dark:border-slate-800/80">
            Gambler’s fallacy caution: On memoryless ticks, P(appear) remains ~10% regardless of absence gap.
          </p>
        </div>
      </div>
    </section>
  );
}
