const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

// Data rates are read in powers of 1024, so round numbers have to be round there.
export function niceRateMax(value: number) {
  let unit = 1024;
  while (value > 1000 * unit) unit *= 1024;
  return (STEPS.find((step) => step * unit >= value) ?? 1000) * unit;
}

export function linePath(values: (number | null)[], x: (index: number) => number, y: (value: number) => number) {
  let path = '';
  let drawing = false;

  values.forEach((value, index) => {
    if (value === null) {
      drawing = false;
      return;
    }
    path += `${drawing ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`;
    // A lone point between two gaps would otherwise be invisible.
    if (!drawing && (values[index + 1] ?? null) === null) path += 'h0.01';
    drawing = true;
  });
  return path;
}

export function nearestIndex(position: number, width: number, count: number) {
  if (count <= 1 || width <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.round((position / width) * (count - 1))));
}
