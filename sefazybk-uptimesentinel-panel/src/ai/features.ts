import type { MeasurementPoint } from '../measurements';
import { MAX_SAMPLE_GAP_MS } from '../incidents';

export const FEATURE_NAMES = [
  'Log response time',
  'Relative latency',
  'Recent relative latency',
  'Latency volatility',
  'Request failure',
  'Recent failure rate',
  'Bad measurement streak',
] as const;

type Observation = Pick<MeasurementPoint, 'time' | 'responseMs' | 'ok'>;

function mean(values: number[]): number {
  if (!values.length) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function standardDeviation(values: number[]): number {
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

/**
 * Extract features using only current and past observations.
 * Incident labels are deliberately excluded from the input type.
 */
export function extractFeatures(points: Observation[]): number[][] {
  const features: number[][] = [];

  const successfulTimes: number[] = [];
  const recentLatencies: number[] = [];
  const recentFailures: number[] = [];
  const recentRatios: number[] = [];

  let streak = 0;
  let previousTime: number | undefined;

  for (const point of points) {
    if (previousTime !== undefined && point.time - previousTime > MAX_SAMPLE_GAP_MS) {
      successfulTimes.length = 0;
      recentLatencies.length = 0;
      recentFailures.length = 0;
      recentRatios.length = 0;
      streak = 0;
    }

    previousTime = point.time;

    const responseMs = Math.max(0, point.responseMs);
    const latency = Math.log1p(responseMs);
    const failed = point.ok ? 0 : 1;

    const baseline = successfulTimes.length ? median(successfulTimes) : undefined;

    const relative = baseline === undefined ? 0 : latency - Math.log1p(baseline);

    const recentRelative = mean(recentRatios);

    recentLatencies.push(latency);
    recentFailures.push(failed);

    if (recentLatencies.length > 5) {
      recentLatencies.shift();
      recentFailures.shift();
    }

    const abnormal = !point.ok || (baseline !== undefined && responseMs > 2 * baseline);

    streak = abnormal ? Math.min(streak + 1, 5) : 0;

    features.push([
      latency,
      relative,
      recentRelative,
      standardDeviation(recentLatencies),
      failed,
      mean(recentFailures),
      streak,
    ]);

    recentRatios.push(relative);

    if (recentRatios.length > 2) {
      recentRatios.shift();
    }

    if (point.ok) {
      successfulTimes.push(responseMs);

      if (successfulTimes.length > 30) {
        successfulTimes.shift();
      }
    }
  }

  return features;
}
