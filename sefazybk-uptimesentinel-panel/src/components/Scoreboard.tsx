import React from 'react';
import { useTheme2 } from '@grafana/ui';
import type { RuleScore } from '../rules';

export interface RuleRow {
  name: string;
  description: string;
  color: string;
  alarmTimes: number[];
  score?: RuleScore;
}

interface Props {
  rows: RuleRow[];
  incidentCount?: number;
  testOnly?: boolean;
}

export function Scoreboard({ rows, incidentCount, testOnly }: Props) {
  const theme = useTheme2();
  const cell: React.CSSProperties = {
    padding: '6px 10px',
    borderBottom: `1px solid ${theme.colors.border.weak}`,
    textAlign: 'left',
    whiteSpace: 'nowrap',
  };
  const header = { ...cell, color: theme.colors.text.secondary };

  return (
    <section style={{ marginTop: 12 }}>
      <h4>Rule comparison{testOnly && ' · Test period only'}</h4>

      {incidentCount === undefined && <p>Enable Ground-truth labels in the query to score the alarms.</p>}
      {incidentCount === 0 && (
        <p>No labelled slowdown or outage in the {testOnly ? 'test period' : 'selected time range'}.</p>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th scope="col" style={header}>
                Rule
              </th>
              <th scope="col" style={header}>
                Alarms
              </th>
              <th scope="col" style={header}>
                Detected
              </th>
              <th scope="col" style={header}>
                Missed
              </th>
              <th scope="col" style={header}>
                False alarms
              </th>
              <th scope="col" style={header}>
                Mean detection delay
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, description, color, alarmTimes, score }) => (
              <tr key={name}>
                <th scope="row" style={cell}>
                  <span aria-hidden="true" style={{ color }}>
                    ●{' '}
                  </span>
                  {name} · {description}
                </th>
                <td style={cell}>{alarmTimes.length}</td>
                <td style={cell}>
                  {score && incidentCount !== undefined ? `${score.detected} / ${incidentCount}` : '—'}
                </td>
                <td style={cell}>{score?.missed ?? '—'}</td>
                <td style={cell}>{score?.falseAlarms ?? '—'}</td>
                <td style={cell}>{score?.meanDelayMs != null ? `${(score.meanDelayMs / 1000).toFixed(1)} s` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.map(({ name, score }) => {
        const count = score?.unscoredAlarms ?? 0;

        return count > 0 ? (
          <p key={name} style={{ marginTop: 8, color: theme.colors.text.secondary }}>
            {name} · {count} {count === 1 ? 'alarm' : 'alarms'} on unlabelled failed requests
            {count === 1 ? ' is' : ' are'} excluded from scoring.
          </p>
        ) : null;
      })}
    </section>
  );
}
