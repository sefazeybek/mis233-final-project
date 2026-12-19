import { mergeMeasurements } from './mergeMeasurements';
import type { Measurement } from './types';

function measurement(ms: number, target = 'demo-api'): Measurement {
  return {
    time: new Date(ms).toISOString(),
    target,
    responseMs: 42,
    status: 200,
    ok: true,
    chaos: null,
    error: null,
  };
}

describe('mergeMeasurements', () => {
  it('removes duplicate REST and WebSocket measurements', () => {
    const result = mergeMeasurements([measurement(1000)], [measurement(1000)], 0, 5000);

    expect(result).toHaveLength(1);
  });

  it('sorts measurements chronologically', () => {
    const result = mergeMeasurements([measurement(3000)], [measurement(1000), measurement(2000)], 0, 5000);

    expect(result.map((row) => Date.parse(row.time))).toEqual([1000, 2000, 3000]);
  });

  it('removes measurements outside the selected time window', () => {
    const result = mergeMeasurements(
      [measurement(1000), measurement(2000)],
      [measurement(3000), measurement(4000)],
      2000,
      3000
    );

    expect(result.map((row) => Date.parse(row.time))).toEqual([2000, 3000]);
  });

  it('keeps different targets with the same timestamp', () => {
    const result = mergeMeasurements([measurement(1000, 'demo-api')], [measurement(1000, 'other-api')], 0, 5000);

    expect(result).toHaveLength(2);
  });
});
