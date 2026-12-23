import { useState } from 'react';

import type { MetricPoint } from '../../types';
import { formatDateTime, formatPercent, formatRate } from './format';

const cell = (value: number | null, format: (value: number) => string) => (value === null ? '—' : format(value));

export function MetricsTable({ points }: { points: MetricPoint[] }) {
  const [open, setOpen] = useState(false);

  return (
    <details className="metrics-table" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Show as a table</summary>
      {open && (
        <div className="metrics-table__scroll" tabIndex={0} role="region" aria-label="Performance history">
          <table>
            <thead>
              <tr>
                {['Time', 'CPU', 'Memory', 'Received', 'Sent', 'Read', 'Written'].map((title) => (
                  <th key={title} scope="col">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((point) => (
                <tr key={point.time}>
                  <td>{formatDateTime(point.time)}</td>
                  <td>{cell(point.cpu, formatPercent)}</td>
                  <td>{cell(point.memory, formatPercent)}</td>
                  <td>{cell(point.netIn, formatRate)}</td>
                  <td>{cell(point.netOut, formatRate)}</td>
                  <td>{cell(point.diskRead, formatRate)}</td>
                  <td>{cell(point.diskWrite, formatRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
