import type { MeasurementPoint } from '../measurements';
import { evaluateExperiment } from './autoExperiment';
import { runExperiment } from './experiment';

function sample(i: number): MeasurementPoint {
  const slow = [3, 4, 5, 17, 18, 21, 22, 23, 32, 33, 34].includes(i);
  const spike = i === 20;
  return {
    time: 1700000000000 + i * 2000,
    responseMs: slow ? 1250 : spike ? 1450 : 40,
    ok: true,
    status: 200,
    error: '',
    chaos: slow ? 'slowdown' : spike ? 'spike' : '',
  };
}

describe('Automatic threshold and refit', () => {
  const points = Array.from({ length: 40 }, (_, i) => sample(i));
  const result = evaluateExperiment(points, 1000, 3);

  it('moves the validation boundary past a slowdown and keeps the outer test intact', () => {
    expect(result.validation?.fitCount).toBe(19);
    expect(result.validation?.validationCount).toBe(5);
    expect(result.validation?.candidates).toHaveLength(13);
    expect(result.splitIndex).toBe(24);
    expect(result.testPoints).toEqual(points.slice(24));
  });

  it('refits on the complete development period at the selected threshold', () => {
    const refit = runExperiment(points, 1000, 3, 0.6, result.threshold);
    const inner = runExperiment(points.slice(0, 24), 1000, 3, 0.75);
    expect(result.trainingCount).toBe(24);
    expect(result.threshold).toBe(result.validation?.selected.threshold);
    expect(result.model).toEqual(refit.model);
    expect(result.model).not.toEqual(inner.model);
    expect(result.ai).toEqual(refit.ai);
  });

  it('keeps selection and fitting independent of later test observations', () => {
    const changed = points.map((p, i) => (i > 24 ? { ...p, responseMs: 3700, chaos: 'spike' } : p));
    const other = evaluateExperiment(changed, 1000, 3);
    expect(other.validation).toEqual(result.validation);
    expect(other.threshold).toBe(result.threshold);
    expect(other.model).toEqual(result.model);
  });

  it('preserves manual evaluation and bypasses validation', () => {
    const manual = evaluateExperiment(points, 1000, 3, 0.6, 0.5, false);
    expect(manual.validation).toBeUndefined();
    expect(manual.threshold).toBe(0.5);
    expect(manual.ai).toEqual(runExperiment(points, 1000, 3).ai);
  });
});
