import type { Measurement } from './types';

export function mergeMeasurements(
  existing: Measurement[],
  incoming: Measurement[],
  fromMs: number,
  toMs: number
): Measurement[] {
  const rows = new Map<string, Measurement>();

  for (const row of [...existing, ...incoming]) {
    const time = Date.parse(row.time);

    if (!Number.isFinite(time) || time < fromMs || time > toMs) {
      continue;
    }

    rows.set(time + ':' + row.target, row);
  }

  return Array.from(rows.values()).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}
