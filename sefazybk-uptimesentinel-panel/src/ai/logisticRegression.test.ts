import { trainLogisticRegression, predictScore } from './logisticRegression';

describe('Logistic regression', () => {
  const features = [
    [30, 0],
    [40, 0],
    [50, 0],
    [60, 0],
    [1100, 1],
    [1200, 1],
    [1300, 1],
    [1400, 1],
  ];

  const labels = [0, 0, 0, 0, 1, 1, 1, 1];

  it('learns to separate normal and incident measurements', () => {
    const model = trainLogisticRegression(features, labels);

    expect(predictScore(model, [45, 0])).toBeLessThan(0.5);
    expect(predictScore(model, [1250, 1])).toBeGreaterThan(0.5);
  });

  it('produces deterministic results', () => {
    const first = trainLogisticRegression(features, labels);
    const second = trainLogisticRegression(features, labels);

    expect(first).toEqual(second);
  });

  it('returns scores between zero and one', () => {
    const model = trainLogisticRegression(features, labels);

    for (const row of [
      [0, 0],
      [500, 1],
      [1000000, 1],
    ]) {
      const score = predictScore(model, row);

      expect(Number.isFinite(score)).toBe(true);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1);
    }
  });

  it('uses training statistics for standardization', () => {
    const model = trainLogisticRegression([[10], [20], [30], [40]], [0, 0, 1, 1]);

    expect(model.means[0]).toBeCloseTo(25);
    expect(model.scales[0]).toBeCloseTo(Math.sqrt(125));

    predictScore(model, [99999]);

    expect(model.means[0]).toBeCloseTo(25);
  });

  it('handles constant features without division by zero', () => {
    const model = trainLogisticRegression(
      [
        [10, 5],
        [20, 5],
        [1000, 5],
        [1200, 5],
      ],
      [0, 0, 1, 1]
    );

    expect(model.scales[1]).toBe(1);
    expect(Number.isFinite(predictScore(model, [50, 5]))).toBe(true);
  });

  it('learns from imbalanced training data', () => {
    const normal = Array.from({ length: 50 }, () => [40]);

    const model = trainLogisticRegression([...normal, [1200], [1300]], [...normal.map(() => 0), 1, 1]);

    expect(predictScore(model, [40])).toBeLessThan(0.5);
    expect(predictScore(model, [1250])).toBeGreaterThan(0.5);
  });

  it('rejects training data containing only one class', () => {
    expect(() => trainLogisticRegression([[10], [20]], [0, 0])).toThrow();

    expect(() => trainLogisticRegression([[10], [20]], [1, 1])).toThrow();
  });

  it('rejects invalid training data', () => {
    expect(() => trainLogisticRegression([], [])).toThrow();

    expect(() => trainLogisticRegression([[10], [20]], [0])).toThrow();

    expect(() => trainLogisticRegression([[10], [NaN]], [0, 1])).toThrow();

    expect(() => trainLogisticRegression([[10], [20]], [0, 2])).toThrow();
  });

  it('rejects predictions with invalid feature dimensions', () => {
    const model = trainLogisticRegression(features, labels);

    expect(() => predictScore(model, [42])).toThrow();
    expect(() => predictScore(model, [42, Infinity])).toThrow();
  });
});
