import { extractFeatures, FEATURE_NAMES } from './features';

function point(index: number, responseMs = 40, ok = true) {
  return {
    time: 1700000000000 + index * 2000,
    responseMs,
    ok,
  };
}

describe('AI feature extraction', () => {
  it('returns seven finite features per measurement', () => {
    const result = extractFeatures([point(0), point(1, 1200), point(2, 0, false)]);

    expect(FEATURE_NAMES).toHaveLength(7);
    expect(result).toHaveLength(3);

    for (const row of result) {
      expect(row).toHaveLength(7);
      expect(row.every(Number.isFinite)).toBe(true);
    }
  });

  it('does not use ground-truth incident labels', () => {
    const original = [
      { ...point(0), chaos: '' },
      { ...point(1, 1500), chaos: 'spike' },
      { ...point(2, 1200), chaos: 'slowdown' },
    ];

    const changed = original.map((row) => ({
      ...row,
      chaos: 'outage',
    }));

    expect(extractFeatures(original)).toEqual(extractFeatures(changed));
  });

  it('does not use future measurements', () => {
    const past = [point(0), point(1, 50), point(2, 1300)];

    const extended = [...past, point(3, 4000), point(4, 2, false)];

    expect(extractFeatures(extended).slice(0, past.length)).toEqual(extractFeatures(past));
  });

  it('detects an increase relative to the previous baseline', () => {
    const result = extractFeatures([point(0), point(1), point(2), point(3, 1200)]);

    expect(result[2][1]).toBeCloseTo(0);
    expect(result[3][1]).toBeGreaterThan(0);
    expect(result[3][6]).toBe(1);
  });

  it('captures fast failed requests and their recent failure rate', () => {
    const result = extractFeatures([point(0), point(1), point(2), point(3, 2, false), point(4, 3, false)]);

    expect(result[4][4]).toBe(1);
    expect(result[4][5]).toBeCloseTo(0.4);
    expect(result[4][6]).toBe(2);
  });

  it('caps the bad measurement streak at five', () => {
    const points = Array.from({ length: 10 }, (_, index) => point(index, 2, false));

    const result = extractFeatures(points);

    expect(result[9][6]).toBe(5);
  });

  it('resets rolling features after a measurement gap', () => {
    const result = extractFeatures([point(0), point(1, 2, false), point(2, 3, false), point(10, 45)]);

    expect(result[3]).toEqual(extractFeatures([point(10, 45)])[0]);
  });
});
