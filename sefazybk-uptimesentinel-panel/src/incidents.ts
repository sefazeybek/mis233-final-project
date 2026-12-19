import type { MeasurementPoint } from './measurements';

export interface Incident {
  kind: 'spike' | 'slowdown' | 'outage' | 'failure';
  start: number;
  end: number;
  count: number;
}

export const MAX_SAMPLE_GAP_MS = 6000;

function getIncidentKind(point: MeasurementPoint): Incident['kind'] | undefined {
  if (point.chaos === 'spike') {
    return 'spike';
  }

  if (point.chaos === 'slowdown') {
    return 'slowdown';
  }

  if (point.chaos === 'outage') {
    return 'outage';
  }

  if (!point.ok) {
    return 'failure';
  }

  return undefined;
}

/**
 * Groups consecutive measurements belonging to the same incident.
 * Isolated spikes are always recorded individually.
 */
export function findIncidents(points: MeasurementPoint[]): Incident[] {
  const incidents: Incident[] = [];
  let current: Incident | undefined;

  for (const point of points) {
    const kind = getIncidentKind(point);

    if (!kind) {
      current = undefined;
      continue;
    }

    if (current && current.kind === kind && kind !== 'spike' && point.time - current.end <= MAX_SAMPLE_GAP_MS) {
      current.end = point.time;
      current.count += 1;
    } else {
      current = {
        kind,
        start: point.time,
        end: point.time,
        count: 1,
      };

      incidents.push(current);
    }
  }

  return incidents;
}
