import { MAX_SAMPLE_GAP_MS, type Incident } from './incidents';
import type { MeasurementPoint } from './measurements';

export interface RuleScore {
  alarmTimes: number[];
  detected: number;
  missed: number;
  falseAlarms: number;
  unscoredAlarms: number;
  meanDelayMs: number | null;
}

/**
 * Raises one alarm per continuous period of slow or failed requests.
 * Detection uses observable measurements only, without incident labels.
 */
export function findAlarms(points: MeasurementPoint[], thresholdMs: number, consecutiveCount: number): number[] {
  const alarmTimes: number[] = [];
  let streak = 0;
  let previousTime: number | undefined;

  for (const point of points) {
    if (previousTime !== undefined && point.time - previousTime > MAX_SAMPLE_GAP_MS) {
      streak = 0;
    }

    previousTime = point.time;

    const isBadMeasurement = !point.ok || point.responseMs > thresholdMs;

    if (isBadMeasurement) {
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

/**
 * Evaluates alarms against labelled slowdowns and outages.
 * Unlabelled failures generate alarms but are excluded from scoring.
 */
export function scoreAlarms(alarmTimes: number[], incidents: Incident[]): RuleScore {
  const targetIncidents = incidents.filter((incident) => incident.kind === 'slowdown' || incident.kind === 'outage');

  const firstDelays = new Map<Incident, number>();
  let falseAlarms = 0;
  let unscoredAlarms = 0;

  for (const time of alarmTimes) {
    const event = incidents.find((incident) => time >= incident.start && time <= incident.end);

    if (event?.kind === 'failure') {
      unscoredAlarms += 1;
      continue;
    }

    if (!event || event.kind === 'spike') {
      falseAlarms += 1;
      continue;
    }

    const delay = time - event.start;
    const previousDelay = firstDelays.get(event);

    if (previousDelay === undefined || delay < previousDelay) {
      firstDelays.set(event, delay);
    }
  }

  const delays = [...firstDelays.values()];
  const detected = delays.length;

  return {
    alarmTimes,
    detected,
    missed: targetIncidents.length - detected,
    falseAlarms,
    unscoredAlarms,
    meanDelayMs: detected > 0 ? delays.reduce((sum, delay) => sum + delay, 0) / detected : null,
  };
}
