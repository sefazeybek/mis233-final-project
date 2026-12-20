import React from 'react';
import { PanelProps } from '@grafana/data';
import { useTheme2 } from '@grafana/ui';
import { findIncidents } from '../incidents';
import { summarize, toMeasurements } from '../measurements';
import { findAlarms, scoreAlarms } from '../rules';
import { SimpleOptions } from '../types';
import { ResponseTimeChart } from './ResponseTimeChart';
import { Scoreboard } from './Scoreboard';

export function SimplePanel({ data, options, width, height, timeRange }: PanelProps<SimpleOptions>) {
  const theme = useTheme2();
  const liveStatus: unknown = data.series[0]?.meta?.custom?.live;
  const liveEnabled = typeof liveStatus === 'boolean';
  const isLive = liveStatus === true;

  const rangeStart = timeRange.from.valueOf();
  const rangeEnd = timeRange.to.valueOf();
  const windowMs = rangeEnd - rangeStart;

  const updatedAt: unknown = data.series[0]?.meta?.custom?.updatedAt;
  const allPoints = toMeasurements(data.series);
  const latestPointMs = allPoints.length > 0 ? allPoints[allPoints.length - 1].time : rangeStart;

  const toMs = liveEnabled && typeof updatedAt === 'number' ? Math.max(updatedAt, latestPointMs) : rangeEnd;
  const fromMs = liveEnabled ? toMs - windowMs : rangeStart;

  const points = allPoints.filter((point) => point.time >= fromMs && point.time <= toMs);
  const thresholdMs = options.thresholdMs ?? 1000;
  const consecutiveCount = options.consecutiveCount ?? 3;
  const summary = summarize(points, thresholdMs);

  const hasLabels = data.series[0]?.fields.some((field) => field.name === 'chaos') ?? false;
  const incidents = hasLabels ? findIncidents(points) : [];
  const incidentCount = hasLabels
    ? incidents.filter((incident) => incident.kind === 'slowdown' || incident.kind === 'outage').length
    : undefined;

  const rules = [
    {
      name: 'Rule A',
      description: 'First slow or failed request',
      count: 1,
      color: theme.colors.warning.text,
    },
    {
      name: 'Rule B',
      description: `${consecutiveCount} slow or failed requests in a row`,
      count: consecutiveCount,
      color: theme.colors.success.text,
    },
  ];

  const ruleRows = rules.map(({ name, description, count, color }) => {
    const alarmTimes = findAlarms(points, thresholdMs, count);
    return {
      name,
      description,
      color,
      alarmTimes,
      score: hasLabels ? scoreAlarms(alarmTimes, incidents) : undefined,
    };
  });

  const metrics = [
    { label: 'Median response', value: summary.medianMs === null ? '—' : `${summary.medianMs} ms` },
    { label: 'Slowest response', value: summary.maxMs === null ? '—' : `${summary.maxMs} ms` },
    {
      label: `Above ${thresholdMs} ms`,
      value: summary.overThresholdPct === null ? '—' : `${summary.overThresholdPct}%`,
    },
    { label: 'Failed requests', value: String(summary.failures) },
  ];

  return (
    <div style={{ width, height, overflow: 'auto', padding: 12, boxSizing: 'border-box' }}>
      {liveEnabled && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            marginBottom: 8,
            fontWeight: 600,
            color: isLive ? theme.colors.success.text : theme.colors.warning.text,
          }}
        >
          <span aria-hidden="true">●</span>
          {isLive ? 'Live' : 'Connecting / Reconnecting'}
        </div>
      )}

      {summary.count > 0 ? (
        <>
          <p>
            {summary.count} measurements in the selected time range
            {summary.failures > 0 && ' · Latency statistics include successful requests only.'}
          </p>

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
            alarmRules={ruleRows}
            thresholdMs={thresholdMs}
            showIncidents={options.showIncidents ?? true}
            fromMs={fromMs}
            toMs={toMs}
            width={width - 24}
          />

          <Scoreboard rows={ruleRows} incidentCount={incidentCount} />
        </>
      ) : (
        <p>No measurements in the selected time range.</p>
      )}

      <p style={{ marginTop: 16, color: theme.colors.text.secondary }}>Developed by Sefa İsmail Zeybek</p>
    </div>
  );
}
