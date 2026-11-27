import type { StatisticalTestsResult } from '../../types/quant';

interface StatisticalTestingPanelProps {
  stats: StatisticalTestsResult;
}

export function StatisticalTestingPanel({ stats }: StatisticalTestingPanelProps) {
  const sufficiencyColor =
    stats.sampleSufficiency.statusLabel === 'HIGH'
      ? 'text-emerald-700 dark:text-emerald-400'
      : stats.sampleSufficiency.statusLabel === 'ADEQUATE'
        ? 'text-cyan-800 dark:text-cyan-300'
        : stats.sampleSufficiency.statusLabel === 'MODERATE'
          ? 'text-amber-700 dark:text-amber-300'
          : 'text-red-700 dark:text-red-400';

  return (
    <section className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-white dark:bg-[#0D1322] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
            Statistical Testing & Uncertainty Diagnostics
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Hypothesis tests, Shannon entropy, serial dependence, and multiple-testing controls.
          </p>
        </div>
        <span className={`text-xs font-mono font-semibold ${sufficiencyColor}`}>
          SAMPLE: {stats.sampleSufficiency.statusLabel} (n={stats.sampleSize})
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
        {/* Confidence Score (StdDev + Low-Entropy Weighting) */}
        <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80 space-y-2">
          <div className="font-semibold text-slate-900 dark:text-slate-200">
            Confidence Score (σ + Entropy)
          </div>
          <div className="font-mono tabular-nums space-y-1 text-slate-800 dark:text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Confidence Score:</span>
              <span
                className={`font-bold ${
                  stats.confidence.score >= 55
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : stats.confidence.score >= 35
                      ? 'text-cyan-800 dark:text-cyan-300'
                      : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {stats.confidence.score.toFixed(1)} / 100
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Recent Freq StdDev (σ):</span>
              <span>{(stats.confidence.frequencyStdDev * 100).toFixed(2)}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Entropy Weight:</span>
              <span>{(stats.confidence.entropyWeight * 100).toFixed(0)}%</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-700 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-300 dark:border-slate-800/80">
            {stats.confidence.interpretation}
          </p>
        </div>

        {/* Chi-Square */}
        <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80 space-y-2">
          <div className="font-semibold text-slate-900 dark:text-slate-200">
            Chi-Square Goodness-of-Fit (df=9)
          </div>
          <div className="font-mono tabular-nums space-y-1 text-slate-800 dark:text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Statistic (&chi;&sup2;):</span>
              <span>{stats.chiSquare.statistic.toFixed(3)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">p-value:</span>
              <span
                className={
                  stats.chiSquare.significantAtAlpha
                    ? 'text-amber-700 dark:text-amber-300 font-semibold'
                    : 'text-slate-900 dark:text-slate-200'
                }
              >
                {stats.chiSquare.pValue.toFixed(4)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Bonferroni &alpha;:</span>
              <span>{stats.chiSquare.bonferroniAlpha.toFixed(4)}</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-700 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-300 dark:border-slate-800/80">
            {stats.chiSquare.interpretation}
          </p>
        </div>

        {/* Entropy */}
        <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80 space-y-2">
          <div className="font-semibold text-slate-900 dark:text-slate-200">
            Shannon Entropy Analysis
          </div>
          <div className="font-mono tabular-nums space-y-1 text-slate-800 dark:text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Observed Bits:</span>
              <span>{stats.entropy.shannonBits.toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Max Uniform Bits:</span>
              <span>{stats.entropy.maxBits.toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Normalized / Redundancy:</span>
              <span>
                {(stats.entropy.normalized * 100).toFixed(1)}% /{' '}
                {(stats.entropy.redundancy * 100).toFixed(1)}%
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-700 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-300 dark:border-slate-800/80">
            High normalized entropy (&gt;98%) indicates near-maximal randomness across digits 0–9.
          </p>
        </div>

        {/* Serial Dependence */}
        <div className="p-4 rounded-lg bg-slate-100 dark:bg-[#080C16] border border-slate-300 dark:border-slate-800/80 space-y-2">
          <div className="font-semibold text-slate-900 dark:text-slate-200">
            Autocorrelation & Serial Dependence
          </div>
          <div className="font-mono tabular-nums space-y-1 text-slate-800 dark:text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Lag-1 Autocorrelation:</span>
              <span>{stats.autocorrelation.lag1.toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Lag-2 Autocorrelation:</span>
              <span>{stats.autocorrelation.lag2.toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Bartlett Lag-1 Z:</span>
              <span
                className={
                  stats.autocorrelation.significantSerialDependence
                    ? 'text-amber-700 dark:text-amber-300 font-semibold'
                    : 'text-slate-900 dark:text-slate-200'
                }
              >
                {stats.autocorrelation.lag1ZScore.toFixed(2)}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-700 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-300 dark:border-slate-800/80">
            {stats.autocorrelation.interpretation}
          </p>
        </div>
      </div>

      {/* Assumptions & Limitations */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-700 dark:text-slate-400 space-y-1">
        <div className="font-semibold text-slate-900 dark:text-slate-300">
          Assumptions & Statistical Limitations
        </div>
        {stats.sampleSufficiency.limitations.map((lim, i) => (
          <div key={i}>• {lim}</div>
        ))}
      </div>
    </section>
  );
}
