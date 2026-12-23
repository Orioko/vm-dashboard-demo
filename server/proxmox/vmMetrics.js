const MAX_POINTS = 240;
const FIELDS = ['cpu', 'memory', 'netIn', 'netOut', 'diskRead', 'diskWrite'];

const toNumber = (value) => (value === undefined || value === null ? null : Number(value));
const toPercent = (part, whole) => (part === null || !whole ? null : Math.min(100, (part / whole) * 100));

function toPoint(sample) {
  return {
    time: sample.time * 1000,
    cpu: toPercent(toNumber(sample.cpu), 1),
    memory: toPercent(toNumber(sample.mem), Number(sample.maxmem)),
    netIn: toNumber(sample.netin),
    netOut: toNumber(sample.netout),
    diskRead: toNumber(sample.diskread),
    diskWrite: toNumber(sample.diskwrite),
  };
}

function average(points, field) {
  const values = points.map((point) => point[field]).filter((value) => value !== null);
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

const isEmpty = (point) => FIELDS.every((field) => point[field] === null);

export function toMetrics(samples) {
  const points = samples.map(toPoint).sort((a, b) => a.time - b.time);
  // The current interval has no averages yet, which would look as if the machine had just stopped.
  if (points.length > 1 && isEmpty(points.at(-1)) && !isEmpty(points.at(-2))) points.pop();

  const size = Math.ceil(points.length / MAX_POINTS);
  if (size <= 1) return points;

  const buckets = [];
  for (let end = points.length; end > 0; end -= size) buckets.unshift(points.slice(Math.max(0, end - size), end));
  return buckets.map((bucket) => ({
    time: bucket.at(-1).time,
    ...Object.fromEntries(FIELDS.map((field) => [field, average(bucket, field)])),
  }));
}
