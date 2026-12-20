import type { MeasurementPoint } from '../measurements';
import { findIncidents } from '../incidents';
import { scoreAlarms, type RuleScore } from '../rules';

export const VALIDATION_THRESHOLDS = Array.from({ length: 13 }, (_, index) => (30 + index * 5) / 100);

export interface ThresholdResult {
  threshold: number;
  score: RuleScore;
  cost: number;
}

export interface ValidationResult {
  selected: ThresholdResult;
  candidates: ThresholdResult[];
}

type AlarmDetector = (points: MeasurementPoint[], scores: number[], threshold: number) => number[];

/**
 * Select an alarm threshold using validation observations only.
 * Each false alarm and each missed incident has equal cost.
 */
export function selectThreshold(
  points: MeasurementPoint[],
  scores: number[],
  detectAlarms: AlarmDetector
): ValidationResult {
  if (points.length === 0 || points.length !== scores.length) {
    throw new Error('Invalid validation data.');
  }

  if (scores.some((score) => !Number.isFinite(score) || score < 0 || score > 1)) {
    throw new Error('Invalid validation scores.');
  }

  const incidents = findIncidents(points);

  const hasIncident = incidents.some((incident) => incident.kind === 'slowdown' || incident.kind === 'outage');

  if (!hasIncident) {
    throw new Error('Validation requires at least one labelled slowdown or outage.');
  }

  const candidates = VALIDATION_THRESHOLDS.map((threshold) => {
    const alarms = detectAlarms(points, scores, threshold);
    const score = scoreAlarms(alarms, incidents);

    return {
      threshold,
      score,
      cost: score.falseAlarms + score.missed,
    };
  });

  const ranked = [...candidates].sort((a, b) => {
    if (a.cost !== b.cost) {
      return a.cost - b.cost;
    }

    const delayA = a.score.meanDelayMs ?? Infinity;
    const delayB = b.score.meanDelayMs ?? Infinity;

    if (delayA !== delayB) {
      return delayA - delayB;
    }

    return a.threshold - b.threshold;
  });

  return {
    selected: ranked[0],
    candidates,
  };
}
