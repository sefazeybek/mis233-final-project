import type { MeasurementPoint } from '../measurements';
import { findModelAlarms, findSplitIndex, runExperiment } from './experiment';

function point(index: number, responseMs = 40, chaos = '', ok = true): MeasurementPoint {
  return {
    time: 1700000000000 + index * 2000,
    responseMs,
    chaos,
    ok,
    status: ok ? 200 : 503,
    error: '',
  };
}

const points = [
  point(0),
  point(1),
  point(2, 1500, 'spike'),
  point(3),
  point(4, 1200, 'slowdown'),
  point(5, 1250, 'slowdown'),
  point(6, 1300, 'slowdown'),
  point(7),
  point(8, 3, 'outage', false),
  point(9, 2, 'outage', false),
  point(10),
  point(11),
  point(12),
  point(13, 1500, 'spike'),
  point(14),
  point(15, 1200, 'slowdown'),
  point(16, 1250, 'slowdown'),
  point(17, 1300, 'slowdown'),
  point(18),
  point(19),
];

describe('AI experiment', () => {
  it('splits measurements chronologically using the training share', () => {
    const result = runExperiment(points, 1000, 3);

    expect(result.splitIndex).toBe(12);
    expect(result.trainingCount).toBe(12);
    expect(result.testCount).toBe(8);
    expect(result.splitTime).toBe(points[12].time);
    expect(result.testPoints).toEqual(points.slice(12));
  });

  it('avoids splitting an incident between training and testing', () => {
    const split = findSplitIndex(points, 0.25);

    expect(split).toBe(7);
    expect(points[split].chaos).toBe('');
  });

  it('does not train on future test measurements', () => {
    const original = runExperiment(points, 1000, 3);

    const modified = points.map((p, index) => (index >= 13 ? { ...p, responseMs: 9000 } : p));

    const changed = runExperiment(modified, 1000, 3);

    expect(original.model).toEqual(changed.model);
  });

  it('does not use test labels to generate predictions', () => {
    const original = runExperiment(points, 1000, 3);

    const modified = points.map((p, index) => (index >= 13 ? { ...p, chaos: 'outage' } : p));

    const changed = runExperiment(modified, 1000, 3);

    expect(original.scores).toEqual(changed.scores);
    expect(original.ai.alarmTimes).toEqual(changed.ai.alarmTimes);
  });

  it('evaluates all three methods on the same test incidents', () => {
    const result = runExperiment(points, 1000, 3);

    expect(result.incidentCount).toBe(1);
    expect(result.ruleA.detected).toBe(1);
    expect(result.ruleA.falseAlarms).toBe(1);
    expect(result.ruleB.detected).toBe(1);
    expect(result.ruleB.falseAlarms).toBe(0);
    expect(result.ruleB.meanDelayMs).toBe(4000);

    for (const rule of [result.ruleA, result.ruleB, result.ai]) {
      expect(rule.detected + rule.missed).toBe(result.incidentCount);

      for (const time of rule.alarmTimes) {
        expect(time).toBeGreaterThanOrEqual(result.splitTime);
      }
    }
  });

  it('excludes unlabelled failures from training', () => {
    const modified = [...points];
    modified[1] = point(1, 2, '', false);

    const result = runExperiment(modified, 1000, 3);

    expect(result.trainingCount).toBe(11);
    expect(result.trainingPositives).toBe(5);
  });

  it('raises only one alarm per continuous predicted incident', () => {
    const samples = [point(0), point(1), point(2), point(3), point(4)];

    const alarms = findModelAlarms(samples, [0.1, 0.8, 0.9, 0.2, 0.7], 0.5);

    expect(alarms).toEqual([samples[1].time, samples[4].time]);
  });

  it('resets the model alarm after a measurement gap', () => {
    const samples = [point(0), point(1), point(10)];

    const alarms = findModelAlarms(samples, [0.9, 0.9, 0.9], 0.5);

    expect(alarms).toEqual([samples[0].time, samples[2].time]);
  });

  it('rejects invalid experiment settings', () => {
    expect(() => runExperiment(points, 1000, 3, 0)).toThrow();
    expect(() => runExperiment(points, 1000, 3, 1)).toThrow();
    expect(() => runExperiment(points, 1000, 3, 0.6, 2)).toThrow();
    expect(() => runExperiment([], 1000, 3)).toThrow();
  });
});
