import './LineChart.css';

import { type KeyboardEvent, type PointerEvent, useId, useRef, useState } from 'react';

import { useElementWidth } from '../../hooks/useElementWidth';
import { linePath, nearestIndex } from './chartScale';

const HEIGHT = 150;
const MARGIN = { top: 8, right: 10, bottom: 22, left: 66 };
const TOOLTIP_WIDTH = 170;

export interface ChartSeries {
  label: string;
  values: (number | null)[];
}

interface LineChartProps {
  title: string;
  times: number[];
  series: ChartSeries[];
  max: number;
  formatValue: (value: number) => string;
  formatTick: (time: number) => string;
  formatTime: (time: number) => string;
}

export function LineChart({ title, times, series, max, formatValue, formatTick, formatTime }: LineChartProps) {
  const titleId = useId();
  const plotRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(plotRef);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const last = times.length - 1;
  const x = (index: number) => MARGIN.left + (last > 0 ? (index / last) * plotWidth : plotWidth);
  const y = (value: number) => MARGIN.top + (1 - Math.min(value, max) / max) * plotHeight;

  const active = activeIndex === null ? null : Math.min(activeIndex, last);
  const tickCount = plotWidth < 320 ? 3 : 5;
  const ticks = last > 0 ? Array.from({ length: tickCount }, (_, i) => Math.round((i / (tickCount - 1)) * last)) : [];
  const empty = series.every(({ values }) => values.every((value) => value === null));
  const display = (value: number | null) => (value === null ? 'No data' : formatValue(value));

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const { left } = event.currentTarget.getBoundingClientRect();
    setActiveIndex(nearestIndex(event.clientX - left - MARGIN.left, plotWidth, times.length));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    setActiveIndex(Math.max(0, Math.min(last, (active ?? last) + step)));
  };

  return (
    <section className="chart" aria-labelledby={titleId}>
      <div className="chart__head">
        <h3 id={titleId} className="chart__title">
          {title}
        </h3>
        {series.length > 1 && (
          <ul className="chart__legend">
            {series.map(({ label }, index) => (
              <li key={label}>
                <span className={`chart__key chart__key--${index + 1}`} />
                {label}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div
        ref={plotRef}
        className="chart__plot"
        style={{ height: HEIGHT }}
        role="group"
        tabIndex={empty ? undefined : 0}
        aria-label={`${title}. Use the left and right arrow keys to read values.`}
        onPointerMove={empty ? undefined : onPointerMove}
        onPointerLeave={() => setActiveIndex(null)}
        onFocus={(event) => {
          if (!empty && event.currentTarget.matches(':focus-visible')) setActiveIndex(last);
        }}
        onBlur={() => setActiveIndex(null)}
        onKeyDown={empty ? undefined : onKeyDown}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden>
            {[0, 0.5, 1].map((share) => (
              <g key={share}>
                <line
                  className="chart__grid"
                  x1={MARGIN.left}
                  x2={MARGIN.left + plotWidth}
                  y1={y(share * max)}
                  y2={y(share * max)}
                />
                <text className="chart__tick" x={MARGIN.left - 8} y={y(share * max)} textAnchor="end" dy="0.32em">
                  {formatValue(share * max)}
                </text>
              </g>
            ))}
            {ticks.map((index, position) => (
              <text
                key={index}
                className="chart__tick"
                x={x(index)}
                y={HEIGHT - 5}
                textAnchor={position === 0 ? 'start' : position === ticks.length - 1 ? 'end' : 'middle'}
              >
                {formatTick(times[index])}
              </text>
            ))}
            {active !== null && (
              <line
                className="chart__crosshair"
                x1={x(active)}
                x2={x(active)}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
              />
            )}
            {series.map(({ label, values }, index) => (
              <path key={label} className={`chart__line chart__line--${index + 1}`} d={linePath(values, x, y)} />
            ))}
            {active !== null &&
              series.map(({ label, values }, index) => {
                const value = values[active];
                if (value === null) return null;
                return (
                  <circle
                    key={label}
                    className={`chart__dot chart__dot--${index + 1}`}
                    cx={x(active)}
                    cy={y(value)}
                    r={4}
                  />
                );
              })}
          </svg>
        )}

        {empty && (
          <p className="chart__empty">
            <span>No data for this period</span>
          </p>
        )}

        {active !== null && (
          <div
            className="chart__tooltip"
            role="status"
            style={{
              width: TOOLTIP_WIDTH,
              left: x(active) + TOOLTIP_WIDTH + 12 > width ? x(active) - TOOLTIP_WIDTH - 12 : x(active) + 12,
            }}
          >
            <span className="chart__tooltip-time">{formatTime(times[active])}</span>
            {series.map(({ label, values }, index) => (
              <span key={label} className="chart__tooltip-row">
                <span className={`chart__key chart__key--${index + 1}`} />
                <strong>{display(values[active])}</strong>
                {label}
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
