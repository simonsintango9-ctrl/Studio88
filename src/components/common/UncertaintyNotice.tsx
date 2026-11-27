import { Info } from 'lucide-react';

interface UncertaintyNoticeProps {
  compact?: boolean;
}

export function UncertaintyNotice({ compact = false }: UncertaintyNoticeProps) {
  return (
    <div className="flex items-start gap-2.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0A101D] text-xs text-slate-700 dark:text-slate-400">
      <Info className="w-4 h-4 text-cyan-700 dark:text-cyan-400 shrink-0 mt-0.5" />
      <p className="leading-relaxed">
        <span className="font-semibold text-slate-950 dark:text-slate-200">Statistical Research Notice:</span>{' '}
        {compact
          ? 'Scores measure historical distribution evidence only—never guaranteed predictions or trading advice.'
          : 'All probability estimates, analytical scores, and digit classifications describe historical empirical structure within the selected tick window. Random synthetic markets carry inherent uncertainty; an observed deviation or overdue digit does not guarantee future outcomes.'}
      </p>
    </div>
  );
}
