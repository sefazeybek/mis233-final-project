import type { MeasurementPoint } from '../measurements';
import { findIncidents, MAX_SAMPLE_GAP_MS } from '../incidents';
import { findAlarms, scoreAlarms, type RuleScore } from '../rules';
import { extractFeatures } from './features';
import { trainLogisticRegression, predictScore, type LogisticModel } from './logisticRegression';

export interface ExperimentResult {
  model: LogisticModel;
  splitIndex: number;
  splitTime: number;
  trainingCount: number;
  trainingPositives: number;
  testCount: number;
  incidentCount: number;
  testPoints: MeasurementPoint[];
  scores: number[];
  ruleA: RuleScore;
  ruleB: RuleScore;
  ai: RuleScore;
  precision: number | null;
  recall: number | null;
}

function getLabel(point: MeasurementPoint): number | null {
  if (point.chaos === 'slowdown' || point.chaos === 'outage') {
    return 1;
  }

  if (!point.ok) {
    return null;
  }

  return 0;
}

/**
 * Move the chronological split forward to a normal measurement
 * so that an injected incident is not divided between the sets.
 */
export function findSplitIndex(points: MeasurementPoint[], trainingShare: number): number {
  let index = Math.floor(points.length * trainingShare);

  while (index < points.length && (!points[index].ok || Boolean(points[index].chaos))) {
    index++;
  }

  return index;
}

/** Raise one alarm per continuous period above the model threshold. */
export function findModelAlarms(points: MeasurementPoint[], scores: number[], threshold: number): number[] {
  const alarms: number[] = [];
  let active = false;

  for (let i = 0; i < points.length; i++) {
    if (i > 0 && points[i].time - points[i - 1].time > MAX_SAMPLE_GAP_MS) {
      active = false;
    }

    const predicted = scores[i] >= threshold;

    if (predicted && !active) {
      alarms.push(points[i].time);
    }

    active = predicted;
  }

  return alarms;
}

/**
 * Train on earlier observations and evaluate all three methods
 * on the same later observations.
 */
export function runExperiment(
  points: MeasurementPoint[],
  thresholdMs: number,
  consecutiveCount: number,
  trainingShare = 0.6,
  modelThreshold = 0.5
): ExperimentResult {
  if (!Number.isFinite(trainingShare) || trainingShare <= 0 || trainingShare >= 1) {
    throw new Error('Training share must be between zero and one.');
  }

  if (!Number.isFinite(modelThreshold) || modelThreshold <= 0 || modelThreshold >= 1) {
    throw new Error('Invalid model threshold.');
  }

  const splitIndex = findSplitIndex(points, trainingShare);

  if (splitIndex < 1 || splitIndex >= points.length) {
    throw new Error('Not enough measurements for training and testing.');
  }

  const features = extractFeatures(points);

  const trainingFeatures: number[][] = [];
  const trainingLabels: number[] = [];

  for (let i = 0; i < splitIndex; i++) {
    const label = getLabel(points[i]);

    if (label !== null) {
      trainingFeatures.push(features[i]);
      trainingLabels.push(label);
    }
  }

  const model = trainLogisticRegression(trainingFeatures, trainingLabels);

  const testPoints = points.slice(splitIndex);

  const scores = features.slice(splitIndex).map((row) => predictScore(model, row));

  const incidents = findIncidents(testPoints);

  const incidentCount = incidents.filter(
    (incident) => incident.kind === 'slowdown' || incident.kind === 'outage'
  ).length;

  const ruleA = scoreAlarms(findAlarms(testPoints, thresholdMs, 1), incidents);

  const ruleB = scoreAlarms(findAlarms(testPoints, thresholdMs, consecutiveCount), incidents);

  const ai = scoreAlarms(findModelAlarms(testPoints, scores, modelThreshold), incidents);

  let truePositives = 0;
  let falsePositives = 0;
  let falseNegatives = 0;

  for (let i = 0; i < testPoints.length; i++) {
    const label = getLabel(testPoints[i]);

    if (label === null) {
      continue;
    }

    const predicted = scores[i] >= modelThreshold;

    if (predicted && label === 1) {
      truePositives++;
    } else if (predicted && label === 0) {
      falsePositives++;
    } else if (!predicted && label === 1) {
      falseNegatives++;
    }
  }

  const precision = truePositives + falsePositives > 0 ? truePositives / (truePositives + falsePositives) : null;

  const recall = truePositives + falseNegatives > 0 ? truePositives / (truePositives + falseNegatives) : null;

  return {
    model,
    splitIndex,
    splitTime: testPoints[0].time,
    trainingCount: trainingLabels.length,
    trainingPositives: trainingLabels.filter((label) => label === 1).length,
    testCount: testPoints.length,
    incidentCount,
    testPoints,
    scores,
    ruleA,
    ruleB,
    ai,
    precision,
    recall,
  };
}
