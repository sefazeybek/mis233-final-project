import type { Measurement } from './types';

// Allow bounded clock drift between the browser and measurement server.
export const FUTURE_TOLERANCE_MS = 5 * 60_000;

export function liveWindow(now: number, windowMs: number) {
  return {
    fromMs: now - windowMs,
    toMs: now + FUTURE_TOLERANCE_MS,
  };
}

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
