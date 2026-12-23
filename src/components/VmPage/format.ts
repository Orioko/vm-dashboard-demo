import type { MetricsRange } from '../../types';

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

const short = (value: number) => String(Number(value.toFixed(value < 10 ? 1 : 0)));

export const formatPercent = (value: number) => `${short(value)}%`;

export function formatBytes(bytes: number) {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${short(value)} ${BYTE_UNITS[unit]}`;
}

export const formatRate = (bytesPerSecond: number) => `${formatBytes(bytesPerSecond)}/s`;

export function formatTick(time: number, range: MetricsRange) {
  const options: Intl.DateTimeFormatOptions =
    range === 'week' ? { day: 'numeric', month: 'short' } : { hour: '2-digit', minute: '2-digit' };
  return new Date(time).toLocaleString('en-GB', options);
}

export const formatDateTime = (time: number) =>
  new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const formatMemory = (mb: number) => (mb < 1024 ? `${mb} MB` : `${short(mb / 1024)} GB`);

export const formatCores = (count: number) => `${count} ${count === 1 ? 'core' : 'cores'}`;

export function formatUptime(milliseconds: number) {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);

  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${minutes % 60} min`;
  return `${minutes} min`;
}
