import React, { useMemo } from 'react';
import { evaluateExperiment } from '../ai/autoExperiment';
import { AiInsights } from './AiInsights';
import { PanelProps } from '@grafana/data';
import { useTheme2 } from '@grafana/ui';
import { findIncidents } from '../incidents';
import { summarize, toMeasurements } from '../measurements';
import { findAlarms, scoreAlarms } from '../rules';
import { SimpleOptions } from '../types';
import { ResponseTimeChart } from './ResponseTimeChart';
import { Scoreboard, type RuleRow } from './Scoreboard';

export function SimplePanel({ data, options, width, height, timeRange }: PanelProps<SimpleOptions>) {
  const theme = useTheme2();
  const liveStatus: unknown = data.series[0]?.meta?.custom?.live;
  const liveEnabled = typeof liveStatus === 'boolean';
  const isLive = liveStatus === true;

  const rangeStart = timeRange.from.valueOf();
  const rangeEnd = timeRange.to.valueOf();
  const windowMs = rangeEnd - rangeStart;

  const updatedAt: unknown = data.series[0]?.meta?.custom?.updatedAt;
  const allPoints = useMemo(() => toMeasurements(data.series), [data.series]);
  const latestPointMs = allPoints.length > 0 ? allPoints[allPoints.length - 1].time : rangeStart;

  const toMs = liveEnabled && typeof updatedAt === 'number' ? Math.max(updatedAt, latestPointMs) : rangeEnd;
  const fromMs = liveEnabled ? toMs - windowMs : rangeStart;

  const points = useMemo(
    () => allPoints.filter((point) => point.time >= fromMs && point.time <= toMs),
    [allPoints, fromMs, toMs]
  );
  const thresholdMs = options.thresholdMs ?? 1000;
  const consecutiveCount = options.consecutiveCount ?? 3;
  const summary = summarize(points, thresholdMs);

  const hasLabels = data.series[0]?.fields.some((field) => field.name === 'chaos') ?? false;
  const trainingShare = (options.trainingPercent ?? 60) / 100;
  const aiThreshold = options.aiThreshold ?? 0.5;
  const showAi = options.showAi ?? false;
  const autoThreshold = options.autoThreshold ?? true;
  const evaluation = useMemo(() => {
    if (!showAi) {
      return { result: undefined, message: '' };
    }
    if (!hasLabels) {
      return { result: undefined, message: 'Enable Ground-truth labels to train the model.' };
    }
    try {
      return {
        result: evaluateExperiment(points, thresholdMs, consecutiveCount, trainingShare, aiThreshold, autoThreshold),
        message: '',
      };
    } catch (error) {
      return { result: undefined, message: error instanceof Error ? error.message : 'Could not train the model.' };
    }
  }, [showAi, hasLabels, points, thresholdMs, consecutiveCount, trainingShare, aiThreshold, autoThreshold]);
  const experiment = evaluation.result;
  const incidents = hasLabels && !experiment ? findIncidents(points) : [];
  const incidentCount = experiment
    ? experiment.incidentCount
    : hasLabels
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

  const ruleRows: RuleRow[] = rules.map(({ name, description, count, color }, index) => {
    if (experiment) {
      const score = index === 0 ? experiment.ruleA : experiment.ruleB;
      return { name, description, color, alarmTimes: score.alarmTimes, score };
    }
    const alarmTimes = findAlarms(points, thresholdMs, count);
    return {
      name,
      description,
      color,
      alarmTimes,
      score: hasLabels ? scoreAlarms(alarmTimes, incidents) : undefined,
    };
  });

  const aiColor = theme.colors.info.text;
  if (experiment) {
    ruleRows.push({
      name: 'AI',
      description:
        (experiment.validation ? 'Auto' : 'Manual') +
        ' · Logistic regression · score ≥ ' +
        experiment.threshold.toFixed(2),
      color: aiColor,
      alarmTimes: experiment.ai.alarmTimes,
      score: experiment.ai,
    });
  }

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

          {evaluation.message && (
            <p role="status" style={{ color: theme.colors.warning.text, marginTop: 12 }}>
              AI unavailable · {evaluation.message} Showing A and B over the full range.
            </p>
          )}
          <ResponseTimeChart
            experiment={experiment}
            points={points}
            alarmRules={ruleRows}
            thresholdMs={thresholdMs}
            showIncidents={options.showIncidents ?? true}
            fromMs={fromMs}
            toMs={toMs}
            width={width - 24}
          />

          <Scoreboard rows={ruleRows} incidentCount={incidentCount} testOnly={Boolean(experiment)} />
          {experiment && <AiInsights result={experiment} />}
        </>
      ) : (
        <p>No measurements in the selected time range.</p>
      )}

      <p style={{ marginTop: 16, color: theme.colors.text.secondary }}>Developed by Sefa İsmail Zeybek</p>
    </div>
  );
}
