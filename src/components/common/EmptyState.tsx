import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-6 border border-slate-300 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0D1322]/60 rounded-lg">
      {icon && <div className="mb-3 text-slate-600 dark:text-slate-400">{icon}</div>}
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-200">{title}</h3>
      <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-400 max-w-md leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 text-xs font-medium bg-cyan-700 text-white dark:bg-cyan-500/15 dark:text-cyan-300 border border-cyan-800 dark:border-cyan-500/30 rounded-md hover:bg-cyan-800 dark:hover:bg-cyan-500/25 transition-colors cursor-pointer whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
