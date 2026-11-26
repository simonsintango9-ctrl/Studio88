import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import type { FrequencyAnalysisResult } from '../../types/quant';
import { formatCI, formatPercent, formatSignedPercent } from '../../utils/formatters';
import { EmptyState } from '../common/EmptyState';

interface DigitFrequencyChartProps {
  frequency: FrequencyAnalysisResult;
}

export function DigitFrequencyChart({ frequency }: DigitFrequencyChartProps) {
  if (frequency.actualCount === 0) {
    return (
      <section className="rounded-xl border border-slate-800/90 bg-[#0D1322] p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Digit Frequency Distribution (0–9)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Waiting for live or simulated ticks to populate frequency metrics.
          </p>
        </div>
        <EmptyState
          title="No Tick Data Buffered"
          description="Connect to the Deriv public WebSocket feed or switch to Simulation Mode to inspect digit frequencies across 0–9."
        />
      </section>
    );
  }

  const chartData = frequency.digits.map((d) => ({
    digit: String(d.digit),
    percentage: Number(d.percentage.toFixed(2)),
    count: d.count,
    deviation: d.deviation,
    classification: d.classification,
    isLatest: frequency.latestDigit === d.digit,
  }));

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0D1322] p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Digit Frequency Distribution (0–9)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
            Sample: {frequency.actualCount} / {frequency.windowSize} ticks · Expected Uniform: 10.00% · Entropy:{' '}
            {(frequency.normalizedEntropy * 100).toFixed(1)}%
          </p>
        </div>
        <div className="text-xs text-slate-400 font-mono tabular-nums">
          Chi-Sq p={frequency.chiSquarePValue.toFixed(4)}
        </div>
      </div>

      {/* Bar Chart */}
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 10, right: 10, left: -16, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
            <XAxis
              dataKey="digit"
              stroke="#64748b"
              tick={{ fill: '#cbd5e1', fontSize: 12, fontFamily: 'JetBrains Mono' }}
              axisLine={{ stroke: '#334155' }}
            />
            <YAxis
              stroke="#64748b"
              tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              tickFormatter={(v) => `${v}%`}
              domain={[0, (max: number) => Math.max(18, Math.ceil(max + 2))]}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
              contentStyle={{
                backgroundColor: '#080C16',
                borderColor: '#334155',
                borderRadius: '8px',
                fontSize: '12px',
                fontFamily: 'JetBrains Mono',
                color: '#f1f5f9',
              }}
              formatter={(value: unknown, _name: unknown, props: { payload?: { count?: number; classification?: string } }) => [
                `${Number(value).toFixed(2)}% (n=${props?.payload?.count ?? 0} · ${props?.payload?.classification ?? 'NEUTRAL'})`,
                'Frequency',
              ]}
            />
            <ReferenceLine
              y={10}
              stroke="#22d3ee"
              strokeDasharray="4 4"
              label={{
                value: '10% Uniform',
                position: 'insideTopRight',
                fill: '#22d3ee',
                fontSize: 10,
              }}
            />
            <Bar dataKey="percentage" radius={[4, 4, 0, 0]}>
              {chartData.map((entry) => {
                let fill = '#334155';
                if (entry.classification === 'HOT') fill = '#10b981';
                else if (entry.classification === 'COLD') fill = '#0ea5e9';
                else if (entry.classification === 'OVERDUE') fill = '#f59e0b';
                else if (entry.isLatest) fill = '#22d3ee';
                else fill = '#475569';
                return <Cell key={entry.digit} fill={fill} />;
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Detailed Digit Metrics Table */}
      <div className="overflow-x-auto border-t border-slate-800/80 pt-4">
        <table className="w-full text-left border-collapse font-mono tabular-nums text-xs">
          <thead>
            <tr className="text-slate-400 border-b border-slate-800">
              <th className="py-2 pr-3 font-sans font-medium">Digit</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Count</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Freq %</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Dev</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Rel Dev</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Z-Score</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Gap</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Avg Int</th>
              <th className="py-2 px-2 text-right font-sans font-medium">Streak</th>
              <th className="py-2 px-2 text-right font-sans font-medium">25t Roll</th>
              <th className="py-2 px-2 text-right font-sans font-medium">95% Wilson CI</th>
              <th className="py-2 pl-2 text-right font-sans font-medium">Class</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50">
            {frequency.digits.map((d) => {
              const isLatest = frequency.latestDigit === d.digit;
              const classColor =
                d.classification === 'HOT'
                  ? 'text-emerald-400'
                  : d.classification === 'COLD'
                    ? 'text-cyan-400'
                    : d.classification === 'OVERDUE'
                      ? 'text-amber-400'
                      : 'text-slate-400';

              return (
                <tr
                  key={d.digit}
                  className={isLatest ? 'bg-cyan-500/10' : 'hover:bg-slate-800/30'}
                >
                  <td className="py-2 pr-3 font-semibold text-slate-100">
                    {d.digit}
                    {isLatest && (
                      <span className="ml-1.5 text-[10px] text-cyan-300 font-sans">
                        LAST
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-200">{d.count}</td>
                  <td className="py-2 px-2 text-right text-slate-100">
                    {formatPercent(d.frequency, 2)}
                  </td>
                  <td
                    className={`py-2 px-2 text-right ${
                      d.deviation > 0
                        ? 'text-emerald-400'
                        : d.deviation < 0
                          ? 'text-red-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {formatSignedPercent(d.deviation, 2)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-300">
                    {formatSignedPercent(d.relativeDeviation, 1)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-300">
                    {d.zScore >= 0 ? `+${d.zScore.toFixed(2)}` : d.zScore.toFixed(2)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-300">
                    {d.ticksSinceLast}t
                  </td>
                  <td className="py-2 px-2 text-right text-slate-400">
                    {d.averageInterval !== null ? d.averageInterval.toFixed(1) : '—'}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-300">
                    {d.currentStreak}/{d.longestStreak}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-300">
                    {formatPercent(d.rollingFrequencyShort, 1)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-400">
                    {formatCI(d.wilsonCI)}
                  </td>
                  <td className={`py-2 pl-2 text-right font-sans font-medium ${classColor}`}>
                    {d.classification}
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
