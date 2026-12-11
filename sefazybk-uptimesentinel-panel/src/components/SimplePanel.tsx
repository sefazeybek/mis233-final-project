import React from 'react';
import { PanelProps } from '@grafana/data';
import { useTheme2 } from '@grafana/ui';
import { summarize, toMeasurements } from '../measurements';
import { SimpleOptions } from '../types';
import { ResponseTimeChart } from './ResponseTimeChart';

export function SimplePanel({
  data,
  options,
  width,
  height,
  timeRange,
}: PanelProps<SimpleOptions>) {
  const theme = useTheme2();
  const points = toMeasurements(data.series);
  const thresholdMs = options.thresholdMs ?? 1000;
  const summary = summarize(points, thresholdMs);

  const metrics = [
    { label: 'Median response', value: `${summary.medianMs} ms` },
    { label: 'Slowest response', value: `${summary.maxMs} ms` },
    { label: `Above ${thresholdMs} ms`, value: `${summary.overThresholdPct}%` },
    { label: 'Failed requests', value: String(summary.failures) },
  ];

  return (
    <div style={{ width, height, overflow: 'auto', padding: 12, boxSizing: 'border-box' }}>
      {summary.count > 0 ? (
        <>
          <p>{summary.count} measurements in the selected time range</p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))',
              gap: 12,
            }}
          >
            {metrics.map(({ label, value }) => (
              <div
                key={label}
                style={{
                  padding: 16,
                  border: `1px solid ${theme.colors.border.weak}`,
                  borderRadius: 6,
                }}
              >
                <div style={{ color: theme.colors.text.secondary }}>{label}</div>
                <strong style={{ fontSize: 24 }}>{value}</strong>
              </div>
            ))}
          </div>

          <ResponseTimeChart
            points={points}
            thresholdMs={thresholdMs}
            showIncidents={options.showIncidents ?? true}
            fromMs={timeRange.from.valueOf()}
            toMs={timeRange.to.valueOf()}
            width={width - 24}
          />
        </>
      ) : (
        <p>No measurements in the selected time range.</p>
      )}

      <p style={{ marginTop: 16, color: theme.colors.text.secondary }}>
        Developed by Sefa İsmail Zeybek
      </p>
    </div>
  );
}