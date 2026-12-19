import { DataFrame, FieldType } from '@grafana/data';

/** Panelin kullandığı tek bir ölçüm. */
export interface MeasurementPoint {
  time: number; // epoch ms
  responseMs: number;
  ok: boolean;
  status: number;
  error: string;
  chaos: string; // '' | 'spike' | 'slowdown' | 'outage'
}

/** Grafana'nın verdiği data frame'i basit bir ölçüm listesine çevirir. */
export function toMeasurements(series: DataFrame[]): MeasurementPoint[] {
  const frame = series[0];
  if (!frame) {
    return [];
  }

  const field = (name: string) => frame.fields.find((f) => f.name === name);
  const time = frame.fields.find((f) => f.type === FieldType.time) ?? field('time');
  const response = field('responseMs');
  if (!time || !response) {
    return [];
  }

  const ok = field('ok');
  const status = field('status');
  const error = field('error');
  const chaos = field('chaos');

  const points: MeasurementPoint[] = [];
  for (let i = 0; i < frame.length; i++) {
    points.push({
      time: Number(time.values[i]),
      responseMs: Number(response.values[i]),
      ok: ok ? Boolean(ok.values[i]) : true,
      status: status ? Number(status.values[i]) : 0,
      error: error ? String(error.values[i] ?? '') : '',
      chaos: chaos ? String(chaos.values[i] ?? '') : '',
    });
  }

  return points.sort((a, b) => a.time - b.time);
}

/** Panelin üstündeki özet kutucukları için hesaplanan değerler. */
export interface Summary {
  count: number;
  medianMs: number | null;
  maxMs: number | null;
  overThresholdPct: number | null;
  failures: number;
}

export function summarize(points: MeasurementPoint[], thresholdMs: number): Summary {
  const successful = points.filter((point) => point.ok);
  const failures = points.length - successful.length;

  if (successful.length === 0) {
    return {
      count: points.length,
      medianMs: null,
      maxMs: null,
      overThresholdPct: null,
      failures,
    };
  }

  const sorted = successful.map((point) => point.responseMs).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  const medianMs = sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];

  const over = successful.filter((point) => point.responseMs > thresholdMs).length;

  return {
    count: points.length,
    medianMs: Math.round(medianMs),
    maxMs: sorted[sorted.length - 1],
    overThresholdPct: Math.round((over / successful.length) * 1000) / 10,
    failures,
  };
}
