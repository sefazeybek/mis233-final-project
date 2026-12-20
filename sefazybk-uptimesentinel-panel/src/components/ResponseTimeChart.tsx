import React, { useState } from 'react';
import { useTheme2 } from '@grafana/ui';
import type { ExperimentResult } from '../ai/experiment';
import type { MeasurementPoint } from '../measurements';

interface Props {
  points: MeasurementPoint[];
  experiment?: ExperimentResult;
  thresholdMs: number;
  showIncidents: boolean;
  fromMs: number;
  toMs: number;
  width: number;
  alarmRules: Array<{
    name: string;
    color: string;
    alarmTimes: number[];
  }>;
}

export function ResponseTimeChart({
  points,
  thresholdMs,
  showIncidents,
  fromMs,
  toMs,
  width,
  alarmRules,
  experiment,
}: Props) {
  const theme = useTheme2();
  // Seçili ölçümün zamanı. Zamanla tutuyoruz ki panel yenilenince seçim kaymasın.
  const [selectedTime, setSelectedTime] = useState<number | null>(null);

  const samples = points.filter((p) => Number.isFinite(p.time) && Number.isFinite(p.responseMs));

  if (samples.length === 0 || toMs <= fromMs) {
    return null;
  }

  const chartWidth = Math.max(240, width);
  const height = 205;
  const left = 55;
  const right = chartWidth - 16;
  const top = 18;
  const bottom = height - 32;

  const peak = samples.reduce((max, p) => Math.max(max, p.responseMs), thresholdMs);
  const ceiling = Math.max(1, Math.ceil(peak * 1.1));
  const x = (time: number) => left + ((time - fromMs) / (toMs - fromMs)) * (right - left);
  const y = (ms: number) => bottom - (ms / ceiling) * (bottom - top);

  const lineColor = theme.colors.primary.main;
  const thresholdColor = theme.colors.warning.text;
  const axisColor = theme.colors.text.secondary;
  const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // İki ölçüm arasında 6 saniyeden uzun boşluk varsa yeni çizgi başlat.
  const path = samples
    .map((p, i) => {
      const startsSegment = i === 0 || p.time - samples[i - 1].time > 6000;
      return `${startsSegment ? 'M' : 'L'}${x(p.time)},${y(p.responseMs)}`;
    })
    .join(' ');

  // ---- Tıklama: tıklanan zamana en yakın ölçümü seç ----
  const nearestSample = (time: number) =>
    samples.reduce((best, p) => (Math.abs(p.time - time) < Math.abs(best.time - time) ? p : best), samples[0]);

  const onChartClick = (event: React.MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - box.left) / box.width) * chartWidth;
    if (svgX < left || svgX > right) {
      return;
    }
    const time = fromMs + ((svgX - left) / (right - left)) * (toMs - fromMs);
    setSelectedTime(nearestSample(time).time);
  };

  const selected = selectedTime === null ? undefined : samples.find((p) => p.time === selectedTime);
  const scoreIndex = selected && experiment ? experiment.testPoints.findIndex((p) => p.time === selected.time) : -1;
  const alarmsHere = selected ? alarmRules.filter((rule) => rule.alarmTimes.includes(selected.time)) : [];

  return (
    <section>
      <h4 style={{ marginTop: 16 }}>Response time (ms)</h4>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${chartWidth} ${height}`}
        role="img"
        aria-label={`Response times with a threshold of ${thresholdMs} milliseconds. Click to see measurement details.`}
        onClick={onChartClick}
        style={{ cursor: 'crosshair' }}
      >
        {experiment && (
          <g pointerEvents="none">
            <rect
              x={left}
              y={top}
              width={Math.max(0, x(experiment.splitTime) - left)}
              height={bottom - top}
              fill={axisColor}
              opacity={0.08}
            />
            <line
              x1={x(experiment.splitTime)}
              x2={x(experiment.splitTime)}
              y1={top}
              y2={bottom}
              stroke={theme.colors.info.text}
              strokeDasharray="4 3"
            />
            <text x={x(experiment.splitTime) - 5} y={13} fontSize={11} textAnchor="end" fill={axisColor}>
              Train
            </text>
            <text x={x(experiment.splitTime) + 5} y={13} fontSize={11} fill={theme.colors.info.text}>
              Test
            </text>
          </g>
        )}
        {showIncidents &&
          samples.map((p, i) => {
            if (p.chaos !== 'spike' && p.chaos !== 'slowdown' && p.chaos !== 'outage') {
              return null;
            }

            const end = Math.min(samples[i + 1]?.time ?? toMs, p.time + 2000, toMs);
            return (
              <rect
                key={`${p.time}-${i}`}
                x={x(p.time)}
                y={top}
                width={Math.max(1, x(end) - x(p.time))}
                height={bottom - top}
                fill={p.chaos === 'spike' ? thresholdColor : p.chaos === 'outage' ? '#a855f7' : theme.colors.error.text}
                opacity={0.25}
              >
                <title>{`${p.chaos} · ${p.responseMs} ms`}</title>
              </rect>
            );
          })}

        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke={axisColor} />
        <line
          x1={left}
          x2={right}
          y1={y(thresholdMs)}
          y2={y(thresholdMs)}
          stroke={thresholdColor}
          strokeDasharray="6 4"
        />
        <text x={left - 6} y={y(thresholdMs) + 4} textAnchor="end" fill={thresholdColor}>
          {thresholdMs}
        </text>
        <text x={left - 6} y={bottom + 4} textAnchor="end" fill={axisColor}>
          0
        </text>

        <path d={path} fill="none" stroke={lineColor} strokeWidth={2} />
        {samples.length === 1 && (
          <circle cx={x(samples[0].time)} cy={y(samples[0].responseMs)} r={3} fill={lineColor} />
        )}

        {samples.map((point, index) => {
          if (point.ok) {
            return null;
          }

          const cx = x(point.time);
          const cy = y(point.responseMs);

          return (
            <g key={`failure-${point.time}-${index}`}>
              <title>{`Failed request · ${point.status || point.error || 'Connection error'}`}</title>
              <path
                d={`M${cx - 4},${cy - 4} L${cx + 4},${cy + 4} M${cx + 4},${cy - 4} L${cx - 4},${cy + 4}`}
                stroke={theme.colors.error.text}
                strokeWidth={2}
                strokeLinecap="round"
                fill="none"
              />
            </g>
          );
        })}

        {/* Selected measurement */}
        {selected && (
          <g pointerEvents="none">
            <line
              x1={x(selected.time)}
              x2={x(selected.time)}
              y1={top}
              y2={bottom}
              stroke={theme.colors.text.primary}
              opacity={0.6}
            />
            <circle
              cx={x(selected.time)}
              cy={y(selected.responseMs)}
              r={5}
              fill={selected.ok ? lineColor : theme.colors.error.text}
              stroke={theme.colors.background.primary}
              strokeWidth={2}
            />
          </g>
        )}

        <text x={left} y={height - 8} fill={axisColor}>
          {clock(fromMs)}
        </text>
        <text x={right} y={height - 8} textAnchor="end" fill={axisColor}>
          {clock(toMs)}
        </text>

        {alarmRules.map((rule, rowIndex) => {
          const markerY = top + 9 + rowIndex * 21;
          const letter = rule.name.replace('Rule ', '');
          const groups: number[][] = [];

          for (const time of rule.alarmTimes) {
            const lastGroup = groups[groups.length - 1];
            if (lastGroup && x(time) - x(lastGroup[lastGroup.length - 1]) < 36) {
              lastGroup.push(time);
            } else {
              groups.push([time]);
            }
          }

          return (
            <g key={rule.name}>
              {rule.alarmTimes.map((time) => (
                <line
                  key={time}
                  x1={x(time)}
                  x2={x(time)}
                  y1={markerY + 8}
                  y2={bottom}
                  stroke={rule.color}
                  strokeDasharray="2 4"
                  opacity={0.45}
                />
              ))}

              {groups.map((times) => {
                const label = times.length === 1 ? letter : `${letter}×${times.length}`;
                const labelWidth = Math.max(16, label.length * 7 + 8);
                const middleX = (x(times[0]) + x(times[times.length - 1])) / 2;
                const labelX = Math.max(left + labelWidth / 2, Math.min(right - labelWidth / 2, middleX));
                const alarmClocks = times.map((time) => new Date(time).toLocaleTimeString());

                return (
                  <g
                    key={times[0]}
                    style={{ cursor: 'pointer' }}
                    onClick={(event) => {
                      event.stopPropagation(); // grafiğin genel tıklamasını tetikleme
                      setSelectedTime((previous) => {
                        const index = previous === null ? -1 : times.indexOf(previous);
                        return times[(index + 1) % times.length];
                      });
                    }}
                  >
                    <title>{`${rule.name} · ${alarmClocks.join(', ')}`}</title>
                    <rect
                      x={labelX - labelWidth / 2}
                      y={markerY - 8}
                      width={labelWidth}
                      height={16}
                      rx={8}
                      fill={rule.color}
                    />
                    <text
                      x={labelX}
                      y={markerY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={10}
                      fontWeight={700}
                      fill={theme.colors.background.primary}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      {/* ---- Detay kutusu ---- */}
      {selected ? (
        <div
          role="status"
          style={{
            marginTop: 8,
            padding: '8px 12px',
            border: `1px solid ${theme.colors.border.medium}`,
            borderRadius: 6,
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px 20px',
            alignItems: 'center',
            fontSize: 13,
          }}
        >
          <strong>{new Date(selected.time).toLocaleTimeString()}</strong>
          <span>
            Response: <strong>{selected.responseMs} ms</strong>
            {!selected.ok ? ' (failed)' : selected.responseMs > thresholdMs ? ' (slow)' : ''}
          </span>
          <span>
            HTTP: <strong>{selected.status || '—'}</strong>
            {selected.ok ? '' : ` · ${selected.error || 'failed'}`}
          </span>
          <span>
            Injected failure: <strong>{selected.chaos || 'none'}</strong>
          </span>
          {experiment && (
            <span>
              {scoreIndex >= 0
                ? 'AI score · ' + experiment.scores[scoreIndex].toFixed(3)
                : 'Training sample · not scored'}
            </span>
          )}
          {(!experiment || scoreIndex >= 0) && (
            <span>
              Alarms: <strong>{alarmsHere.length > 0 ? alarmsHere.map((rule) => rule.name).join(', ') : 'none'}</strong>
            </span>
          )}
          <button
            type="button"
            onClick={() => setSelectedTime(null)}
            aria-label="Close measurement details"
            style={{
              marginLeft: 'auto',
              background: 'none',
              border: 'none',
              color: theme.colors.text.secondary,
              cursor: 'pointer',
              fontSize: 16,
            }}
          >
            ×
          </button>
        </div>
      ) : (
        <p style={{ margin: '6px 0 0', fontSize: 12, color: theme.colors.text.secondary }}>
          Click the chart or an alarm label to see measurement details.
        </p>
      )}
    </section>
  );
}
