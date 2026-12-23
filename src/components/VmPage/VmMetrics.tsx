import { useState } from 'react';

import { useRemote } from '../../hooks/useRemote';
import type { MetricPoint, MetricsRange } from '../../types';
import { niceRateMax } from './chartScale';
import { formatDateTime, formatPercent, formatRate, formatTick } from './format';
import { LineChart } from './LineChart';
import { MetricsTable } from './MetricsTable';

const REFRESH_MS = 60_000;

const RANGES: readonly { value: MetricsRange; label: string }[] = [
  { value: 'hour', label: 'Last hour' },
  { value: 'day', label: 'Last day' },
  { value: 'week', label: 'Last week' },
];

type Field = Exclude<keyof MetricPoint, 'time'>;

const CHARTS: readonly {
  title: string;
  unit: 'percent' | 'rate';
  series: readonly { label: string; field: Field }[];
}[] = [
  { title: 'CPU usage', unit: 'percent', series: [{ label: 'CPU', field: 'cpu' }] },
  { title: 'Memory usage', unit: 'percent', series: [{ label: 'Memory', field: 'memory' }] },
  {
    title: 'Network traffic',
    unit: 'rate',
    series: [
      { label: 'Received', field: 'netIn' },
      { label: 'Sent', field: 'netOut' },
    ],
  },
  {
    title: 'Disk throughput',
    unit: 'rate',
    series: [
      { label: 'Read', field: 'diskRead' },
      { label: 'Written', field: 'diskWrite' },
    ],
  },
];

export function VmMetrics({ vmPath }: { vmPath: string }) {
  const [range, setRange] = useState<MetricsRange>('hour');
  const { data, stale, error } = useRemote<{ points: MetricPoint[] }>(`${vmPath}/metrics/${range}`, {
    refreshMs: REFRESH_MS,
  });
  const points = data?.points ?? [];
  const times = points.map((point) => point.time);

  return (
    <section aria-labelledby="vm-metrics-title">
      <div className="vm-page__section-head">
        <h2 id="vm-metrics-title" className="vm-page__section-title">
          Performance
        </h2>
        <select
          className="field"
          aria-label="Period"
          value={range}
          onChange={(event) => setRange(event.target.value as MetricsRange)}
        >
          {RANGES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="vm-page__error" role="alert">
          Could not load the history: {error}
        </p>
      )}
      {!data && !error && <p className="vm-page__muted">Loading history…</p>}

      {data && (
        <div className={stale ? 'vm-page__stale' : undefined}>
          <div className="vm-page__charts">
            {CHARTS.map(({ title, unit, series }) => {
              const lines = series.map(({ label, field }) => ({ label, values: points.map((point) => point[field]) }));
              const highest = Math.max(0, ...lines.flatMap(({ values }) => values.map((value) => value ?? 0)));
              return (
                <LineChart
                  key={title}
                  title={title}
                  times={times}
                  series={lines}
                  max={unit === 'percent' ? 100 : niceRateMax(highest)}
                  formatValue={unit === 'percent' ? formatPercent : formatRate}
                  formatTick={(time) => formatTick(time, range)}
                  formatTime={formatDateTime}
                />
              );
            })}
          </div>
          <MetricsTable points={points} />
        </div>
      )}
    </section>
  );
}
