export interface LogisticModel {
  weights: number[];
  bias: number;
  means: number[];
  scales: number[];
}

const LEARNING_RATE = 0.1;
const EPOCHS = 800;
const L2 = 0.01;

function sigmoid(value: number): number {
  if (value >= 0) {
    return 1 / (1 + Math.exp(-value));
  }

  const exp = Math.exp(value);
  return exp / (1 + exp);
}

function dot(a: number[], b: number[]): number {
  let result = 0;

  for (let i = 0; i < a.length; i++) {
    result += a[i] * b[i];
  }

  return result;
}

/**
 * Fit a binary logistic regression model using full-batch
 * gradient descent and class-balanced training weights.
 * Standardization uses training observations only.
 */
export function trainLogisticRegression(features: number[][], labels: number[]): LogisticModel {
  if (!features.length || features.length !== labels.length) {
    throw new Error('Invalid training data');
  }

  const n = features.length;
  const dimensions = features[0].length;

  if (dimensions === 0 || features.some((row) => row.length !== dimensions || !row.every(Number.isFinite))) {
    throw new Error('Invalid feature values');
  }

  if (labels.some((label) => label !== 0 && label !== 1)) {
    throw new Error('Labels must be binary');
  }

  const positives = labels.filter((label) => label === 1).length;
  const negatives = n - positives;

  if (positives === 0 || negatives === 0) {
    throw new Error('Training requires both incident and normal measurements');
  }

  const means: number[] = [];
  const scales: number[] = [];

  for (let j = 0; j < dimensions; j++) {
    const mean = features.reduce((sum, row) => sum + row[j], 0) / n;

    const variance = features.reduce((sum, row) => sum + (row[j] - mean) ** 2, 0) / n;

    means.push(mean);
    scales.push(Math.sqrt(variance) || 1);
  }

  const standardized = features.map((row) => row.map((value, j) => (value - means[j]) / scales[j]));

  const weights = new Array<number>(dimensions).fill(0);
  let bias = 0;

  const positiveWeight = n / (2 * positives);
  const negativeWeight = n / (2 * negatives);

  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    const gradient = new Array<number>(dimensions).fill(0);
    let biasGradient = 0;

    for (let i = 0; i < n; i++) {
      const row = standardized[i];
      const prediction = sigmoid(dot(weights, row) + bias);

      const sampleWeight = labels[i] === 1 ? positiveWeight : negativeWeight;

      const error = (prediction - labels[i]) * sampleWeight;

      biasGradient += error;

      for (let j = 0; j < dimensions; j++) {
        gradient[j] += error * row[j];
      }
    }

    for (let j = 0; j < dimensions; j++) {
      const regularizedGradient = gradient[j] / n + L2 * weights[j];

      weights[j] -= LEARNING_RATE * regularizedGradient;
    }

    bias -= (LEARNING_RATE * biasGradient) / n;
  }

  return { weights, bias, means, scales };
}

/** Return the model's incident score between zero and one. */
export function predictScore(model: LogisticModel, features: number[]): number {
  if (features.length !== model.weights.length || !features.every(Number.isFinite)) {
    throw new Error('Invalid prediction features');
  }

  const standardized = features.map((value, j) => (value - model.means[j]) / model.scales[j]);

  return sigmoid(dot(model.weights, standardized) + model.bias);
}
