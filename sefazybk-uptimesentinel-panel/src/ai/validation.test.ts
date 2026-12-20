import type { MeasurementPoint } from '../measurements';
import { findModelAlarms } from './experiment';
import { selectThreshold, VALIDATION_THRESHOLDS } from './validation';

function point(index: number, chaos = ''): MeasurementPoint {
  return {
    time: 1700000000000 + index * 2000,
    responseMs: chaos ? 1200 : 40,
    ok: true,
    status: 200,
    error: '',
    chaos,
  };
}

describe('Validation threshold selection', () => {
  it('evaluates thirteen predefined thresholds', () => {
    expect(VALIDATION_THRESHOLDS).toHaveLength(13);
    expect(VALIDATION_THRESHOLDS[0]).toBe(0.3);
    expect(VALIDATION_THRESHOLDS[12]).toBe(0.9);
  });

  it('minimizes false alarms and missed incidents', () => {
    const points = [point(0), point(1, 'spike'), point(2), point(3, 'slowdown'), point(4, 'slowdown'), point(5)];

    const result = selectThreshold(points, [0.1, 0.6, 0.1, 0.8, 0.85, 0.1], findModelAlarms);

    expect(result.selected.threshold).toBe(0.65);
    expect(result.selected.cost).toBe(0);
    expect(result.selected.score.detected).toBe(1);
    expect(result.selected.score.falseAlarms).toBe(0);
    expect(result.candidates).toHaveLength(13);
  });

  it('prefers lower detection delay when costs are equal', () => {
    const points = [point(0), point(1, 'slowdown'), point(2, 'slowdown'), point(3)];

    const result = selectThreshold(points, [0.1, 0.6, 0.95, 0.1], findModelAlarms);

    const delayed = result.candidates.find((candidate) => candidate.threshold === 0.8);

    expect(delayed?.cost).toBe(0);
    expect(delayed?.score.meanDelayMs).toBe(2000);
    expect(result.selected.score.meanDelayMs).toBe(0);
  });

  it('prefers the lower threshold when cost and delay are equal', () => {
    const points = [point(0), point(1, 'slowdown'), point(2)];

    const result = selectThreshold(points, [0.1, 0.95, 0.1], findModelAlarms);

    expect(result.selected.threshold).toBe(0.3);
  });

  it('rejects validation data without labelled incidents', () => {
    expect(() => selectThreshold([point(0), point(1, 'spike')], [0.1, 0.8], findModelAlarms)).toThrow();
  });

  it('rejects invalid validation scores', () => {
    const points = [point(0), point(1, 'slowdown')];

    expect(() => selectThreshold(points, [0.1], findModelAlarms)).toThrow();

    expect(() => selectThreshold(points, [0.1, NaN], findModelAlarms)).toThrow();

    expect(() => selectThreshold(points, [0.1, 1.5], findModelAlarms)).toThrow();
  });
});
