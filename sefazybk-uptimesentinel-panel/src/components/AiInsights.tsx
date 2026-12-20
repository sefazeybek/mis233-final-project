import React from 'react';
import { useTheme2 } from '@grafana/ui';
import type { EvaluatedExperiment } from '../ai/autoExperiment';
import { FEATURE_NAMES } from '../ai/features';

function percent(value: number | null) {
  return value === null ? '—' : (value * 100).toFixed(1) + '%';
}

export function AiInsights({ result }: { result: EvaluatedExperiment }) {
  const theme = useTheme2();
  const weights = FEATURE_NAMES.map((name, i) => ({ name, weight: result.model.weights[i] })).sort(
    (a, b) => Math.abs(b.weight) - Math.abs(a.weight)
  );
  const max = Math.max(0.001, ...weights.map((item) => Math.abs(item.weight)));
  const excluded = result.splitIndex - result.trainingCount;
  return (
    <section style={{ marginTop: 16 }}>
      <h4>Logistic regression</h4>
      {result.validation && (
        <div style={{ borderLeft: '3px solid ' + theme.colors.info.text, paddingLeft: 10, marginBottom: 10 }}>
          <strong>Auto threshold · {result.threshold.toFixed(2)}</strong>
          {' · Initial fit '}
          {result.validation.fitCount}
          {' · Validation '}
          {result.validation.validationCount}
          {' · Refit '}
          {result.trainingCount}
          <div style={{ color: theme.colors.text.secondary, fontSize: 12 }}>
            Validation results before refit · {result.validation.candidates.length} thresholds compared
            {' · False alarms '}
            {result.validation.selected.score.falseAlarms}
            {' · Missed '}
            {result.validation.selected.score.missed}
            {' · Cost '}
            {result.validation.selected.cost}
          </div>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 24px', marginBottom: 8 }}>
        <span>
          Training samples <strong>{result.trainingCount}</strong> ({result.trainingPositives} positive)
        </span>
        <span>
          Test samples <strong>{result.testCount}</strong>
        </span>
        <span>
          Precision <strong>{percent(result.precision)}</strong>
        </span>
        <span>
          Recall <strong>{percent(result.recall)}</strong>
        </span>
      </div>
      <p style={{ color: theme.colors.text.secondary, fontSize: 12 }}>
        Precision and recall use individual test measurements. The table above scores incidents.
        {excluded > 0 && ' Excluded from training · ' + excluded + ' unlabelled failures.'}
      </p>
      <details>
        <summary style={{ cursor: 'pointer', color: theme.colors.info.text }}>Learned weights</summary>
        <p style={{ marginTop: 8 }}>
          Positive weights raise the score and negative weights lower it, holding other features constant.
        </p>
        <table style={{ width: '100%', maxWidth: 660 }}>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: 'left' }}>
                Standardized feature
              </th>
              <th scope="col">Magnitude</th>
              <th scope="col" style={{ textAlign: 'right' }}>
                Weight
              </th>
            </tr>
          </thead>
          <tbody>
            {weights.map(({ name, weight }) => (
              <tr key={name}>
                <th scope="row" style={{ textAlign: 'left', fontWeight: 400, padding: '4px 0' }}>
                  {name}
                </th>
                <td style={{ width: '40%' }}>
                  <div
                    aria-hidden="true"
                    style={{
                      height: 6,
                      borderRadius: 3,
                      background: weight >= 0 ? theme.colors.info.text : theme.colors.warning.text,
                      width: (100 * Math.abs(weight)) / max + '%',
                    }}
                  />
                </td>
                <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{weight.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>Intercept · {result.model.bias.toFixed(3)}</small>
      </details>
    </section>
  );
}
