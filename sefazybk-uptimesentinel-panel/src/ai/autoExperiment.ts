import type { MeasurementPoint } from '../measurements';
import { findModelAlarms, findSplitIndex, runExperiment, type ExperimentResult } from './experiment';
import { selectThreshold, type ValidationResult } from './validation';

export interface EvaluatedExperiment extends ExperimentResult {
  threshold: number;
  validation?: ValidationResult & {
    fitCount: number;
    validationCount: number;
  };
}

/**
 * Select a threshold on the last quarter of the development period.
 * The nested experiment only receives the prefix before the outer test.
 * Its temporary decision threshold does not affect the continuous scores.
 */
export function evaluateExperiment(
  points: MeasurementPoint[],
  thresholdMs: number,
  consecutiveCount: number,
  trainingShare = 0.6,
  manualThreshold = 0.5,
  automatic = true
): EvaluatedExperiment {
  if (!automatic) {
    return {
      ...runExperiment(points, thresholdMs, consecutiveCount, trainingShare, manualThreshold),
      threshold: manualThreshold,
    };
  }

  if (!Number.isFinite(trainingShare) || trainingShare <= 0 || trainingShare >= 1) {
    throw new Error('Invalid training share.');
  }
  const split = findSplitIndex(points, trainingShare);
  if (split < 2 || split >= points.length) {
    throw new Error('Select a longer time range for validation and testing.');
  }

  const development = points.slice(0, split);
  const inner = runExperiment(development, thresholdMs, consecutiveCount, 0.75);
  const validation = selectThreshold(inner.testPoints, inner.scores, findModelAlarms);
  const threshold = validation.selected.threshold;

  // Refit with all eligible development rows, keeping the chosen threshold fixed.
  const final = runExperiment(points, thresholdMs, consecutiveCount, trainingShare, threshold);
  return {
    ...final,
    threshold,
    validation: {
      ...validation,
      fitCount: inner.trainingCount,
      validationCount: inner.testCount,
    },
  };
}
