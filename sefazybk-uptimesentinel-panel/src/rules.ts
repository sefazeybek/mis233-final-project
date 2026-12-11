import type { Incident } from './incidents';
import type { MeasurementPoint } from './measurements';

export interface RuleScore {
  alarmTimes: number[];
  detected: number;
  missed: number;
  falseAlarms: number;
  meanDelayMs: number | null;
}

// points, toMeasurements tarafından zaman sırasına konmuş ölçümlerdir.
export function findAlarms(
  points: MeasurementPoint[],
  thresholdMs: number,
  consecutiveCount: number
): number[] {
  const alarmTimes: number[] = [];
  let streak = 0;
  let previousTime: number | undefined;

  for (const point of points) {
    if (previousTime !== undefined && point.time - previousTime > 6000) {
      streak = 0;
    }
    previousTime = point.time;

    if (point.responseMs > thresholdMs) {
      streak += 1;
      if (streak === consecutiveCount) {
        alarmTimes.push(point.time);
      }
    } else {
      streak = 0;
    }
  }

  return alarmTimes;
}

export function scoreAlarms(alarmTimes: number[], incidents: Incident[]): RuleScore {
  const slowdowns = incidents.filter((incident) => incident.kind === 'slowdown');
  const firstDelays = new Map<Incident, number>();
  let falseAlarms = 0;

  for (const time of alarmTimes) {
    const event = slowdowns.find((incident) => time >= incident.start && time <= incident.end);

    if (!event) {
      falseAlarms += 1;
    } else if (!firstDelays.has(event)) {
      firstDelays.set(event, time - event.start);
    }
  }

  const delays = [...firstDelays.values()];
  const detected = delays.length;

  return {
    alarmTimes,
    detected,
    missed: slowdowns.length - detected,
    falseAlarms,
    meanDelayMs: detected > 0
      ? delays.reduce((sum, delay) => sum + delay, 0) / detected
      : null,
  };
}