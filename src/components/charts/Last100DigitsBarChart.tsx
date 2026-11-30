import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMarketStore } from '../../stores/useMarketStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { FeedMode, TickRecord } from '../../types/market';
import { DIGITS, type Digit } from '../../types/quant';
import { EmptyState } from '../common/EmptyState';

export interface Last100DigitDatum {
  digit: string;
  digitValue: Digit;
  count: number;
  percentage: number;
  deviation: number;
  isLatest: boolean;
  isHot: boolean;
  isCold: boolean;
}

export interface Last100DistributionSummary {
  data: Last100DigitDatum[];
  sampleCount: number;
  latestDigit: Digit | null;
  hottestDigit: Digit | null;
  coldestDigit: Digit | null;
}

export function computeLast100DigitDistribution(
  ticks: TickRecord[],
): Last100DistributionSummary {
  const validDigits: Digit[] = [];
  for (let i = ticks.length - 1; i >= 0 && validDigits.length < 100; i--) {
    const t = ticks[i];
    if (t.lastDigit !== null && t.precisionStatus !== 'INVALID') {
      validDigits.push(t.lastDigit);
    }
  }
  validDigits.reverse();

  const counts = new Array<number>(10).fill(0);
  for (const d of validDigits) {
    counts[d]++;
  }

  const sampleCount = validDigits.length;
  const latestDigit = sampleCount > 0 ? validDigits[sampleCount - 1] : null;

  let maxCount = -1;
  let minCount = Number.POSITIVE_INFINITY;
  let hottestDigit: Digit | null = null;
  let coldestDigit: Digit | null = null;

  if (sampleCount > 0) {
    for (const d of DIGITS) {
      if (counts[d] > maxCount) {
        maxCount = counts[d];
        hottestDigit = d;
      }
      if (counts[d] < minCount) {
        minCount = counts[d];
        coldestDigit = d;
      }
    }
  }

  const data: Last100DigitDatum[] = DIGITS.map((d) => {
    const count = counts[d];
    const percentage = sampleCount > 0 ? (count / sampleCount) * 100 : 0;
    const deviation = sampleCount > 0 ? percentage - 10 : 0;
    return {
      digit: String(d),
      digitValue: d,
      count,
      percentage: Number(percentage.toFixed(2)),
      deviation: Number(deviation.toFixed(2)),
      isLatest: latestDigit === d,
      isHot: sampleCount > 0 && count === maxCount && maxCount > minCount,
      isCold: sampleCount > 0 && count === minCount && maxCount > minCount,
    };
  });

  return {
    data,
    sampleCount,
    latestDigit,
    hottestDigit,
    coldestDigit,
  };
}

interface Last100DigitsBarChartProps {
  ticks?: TickRecord[];
  symbol?: string;
  feedMode?: FeedMode;
}

export function Last100DigitsBarChart({
  ticks: propTicks,
  symbol: propSymbol,
  feedMode: propFeedMode,
}: Last100DigitsBarChartProps) {
  const storeFeedMode = useMarketStore((s) => s.feedMode);
  const storeSymbol = useMarketStore((s) => s.selectedSymbol);
  const storeLiveTicks = useMarketStore(
    (s) => s.liveTicksBySymbol[s.selectedSymbol],
  );
  const storeSimTicks = useMarketStore(
    (s) => s.simTicksBySymbol[s.selectedSymbol],
  );
  const themeMode = useSettingsStore((s) => s.themeMode);

  const feedMode = propFeedMode ?? storeFeedMode;
  const symbol = propSymbol ?? storeSymbol;
  const ticks = useMemo(
    () =>
      propTicks ??
      (feedMode === 'LIVE' ? storeLiveTicks ?? [] : storeSimTicks ?? []),
    [propTicks, feedMode, storeLiveTicks, storeSimTicks],
  );

  const isDark = themeMode === 'deep-space';
  const summary = useMemo(() => computeLast100DigitDistribution(ticks), [ticks]);

  if (summary.sampleCount === 0) {
    return (
      <section
        aria-label="Last 100 Digits Frequency Bar Chart"
        className="rounded-xl border border-slate-300 dark:border-[#1E2A4A] bg-white dark:bg-[#0D1528] p-5"
      >
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
            Last 100 Digits Frequency ({symbol})
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Waiting for incoming ticks from the current Deriv asset stream.
          </p>
        </div>
        <EmptyState
          title="Awaiting Last 100 Digits Stream"
          description="Connect to the Deriv asset stream or switch to Simulation Mode to chart the real-time distribution of the last 100 digits."
        />
      </section>
    );
  }

  return (
    <section
      aria-label="Last 100 Digits Frequency Bar Chart"
      className="rounded-2xl border border-slate-300 dark:border-[#232733] bg-white dark:bg-[#11141B] p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">
            Real-Time Last 100 Digits Frequency ({symbol})
          </h2>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums flex flex-wrap items-center gap-2">
            <span>Window: {summary.sampleCount}/100 digits</span>
            <span aria-hidden="true">·</span>
            <span>
              Current:{' '}
              <strong className="text-amber-700 dark:text-[#FACC15]">
                {summary.latestDigit ?? '—'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Hottest:{' '}
              <strong className="text-rose-700 dark:text-[#FB7185]">
                {summary.hottestDigit ?? '—'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Coldest:{' '}
              <strong className="text-emerald-700 dark:text-[#4ADE80]">
                {summary.coldestDigit ?? '—'}
              </strong>
            </span>
          </div>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {feedMode === 'LIVE' ? 'Live Public WS' : 'Simulation Stream'} · 10.0% Baseline
        </div>
      </div>

      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={summary.data}
            margin={{ top: 18, right: 12, left: -16, bottom: 2 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={isDark ? '#232733' : '#cbd5e1'}
              vertical={false}
            />
            <XAxis
              dataKey="digit"
              stroke={isDark ? '#64748b' : '#475569'}
              tick={{
                fill: isDark ? '#e2e8f0' : '#020617',
                fontSize: 12,
                fontFamily: 'JetBrains Mono',
                fontWeight: 600,
              }}
              axisLine={{ stroke: isDark ? '#2C3242' : '#64748b' }}
            />
            <YAxis
              stroke={isDark ? '#64748b' : '#475569'}
              tick={{
                fill: isDark ? '#94a3b8' : '#1e293b',
                fontSize: 11,
                fontFamily: 'JetBrains Mono',
              }}
              tickFormatter={(v) => `${v}%`}
              domain={[0, (max: number) => Math.max(20, Math.ceil(max + 3))]}
              axisLine={false}
            />
            <Tooltip
              cursor={{
                fill: isDark
                  ? 'rgba(245, 184, 65, 0.08)'
                  : 'rgba(15, 23, 42, 0.06)',
              }}
              contentStyle={{
                backgroundColor: isDark ? '#0B0D13' : '#ffffff',
                borderColor: isDark ? '#2C3242' : '#64748b',
                borderRadius: '8px',
                fontSize: '12px',
                fontFamily: 'JetBrains Mono',
                color: isDark ? '#f1f5f9' : '#020617',
              }}
              formatter={(
                value: unknown,
                _name: unknown,
                props: { payload?: Last100DigitDatum },
              ) => {
                const payload = props?.payload;
                const dev = payload?.deviation ?? 0;
                const devStr = dev >= 0 ? `+${dev.toFixed(1)}%` : `${dev.toFixed(1)}%`;
                return [
                  `${Number(value).toFixed(1)}% (${payload?.count ?? 0}/${summary.sampleCount} · ${devStr})`,
                  `Digit ${payload?.digit ?? ''}`,
                ];
              }}
            />
            <ReferenceLine
              y={10}
              stroke={isDark ? '#E5A93B' : '#b45309'}
              strokeDasharray="4 4"
              label={{
                value: '10% Uniform',
                position: 'insideTopRight',
                fill: isDark ? '#E5A93B' : '#b45309',
                fontSize: 10,
              }}
            />
            <Bar
              dataKey="percentage"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="percentage"
                position="top"
                formatter={(val: unknown) => `${Math.round(Number(val))}%`}
                style={{
                  fill: isDark ? '#cbd5e1' : '#1e293b',
                  fontSize: 10,
                  fontFamily: 'JetBrains Mono',
                }}
              />
              {summary.data.map((entry) => {
                let fill = isDark ? '#3B4254' : '#64748b';
                if (entry.isLatest) {
                  fill = isDark ? '#FACC15' : '#d97706';
                } else if (entry.isHot) {
                  fill = isDark ? '#FB7185' : '#e11d48';
                } else if (entry.isCold) {
                  fill = isDark ? '#4ADE80' : '#059669';
                }
                return <Cell key={entry.digit} fill={fill} />;
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
