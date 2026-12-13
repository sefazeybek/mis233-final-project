import type { MeasurementPoint } from './measurements';

export interface Incident {
  kind: 'spike' | 'slowdown';
  start: number;
  end: number;
  count: number;
}

const MAX_SAMPLE_GAP_MS = 6000;

// toMeasurements, ölçümleri eskiden yeniye sıralı döndürür.
export function findIncidents(points: MeasurementPoint[]): Incident[] {
  const incidents: Incident[] = [];
  let slowdown: Incident | undefined;

  for (const point of points) {
    if (point.chaos !== 'slowdown') {
      slowdown = undefined;

      if (point.chaos === 'spike') {
        incidents.push({
          kind: 'spike',
          start: point.time,
          end: point.time,
          count: 1,
        });
      }
      continue;
    }

    if (slowdown && point.time - slowdown.end <= MAX_SAMPLE_GAP_MS) {
      slowdown.end = point.time;
      slowdown.count += 1;
    } else {
      slowdown = {
        kind: 'slowdown',
        start: point.time,
        end: point.time,
        count: 1,
      };
      incidents.push(slowdown);
    }
  }

  return incidents;
}
