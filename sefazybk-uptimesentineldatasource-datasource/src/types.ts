import { DataSourceJsonData } from '@grafana/data';
import { DataQuery } from '@grafana/schema';

export interface MyQuery extends DataQuery {
  target?: string;
  includeLabels?: boolean;
  live?: boolean;
}

export const DEFAULT_QUERY: Partial<MyQuery> = {
  target: 'demo-api',
  includeLabels: true,
  live: false,
};

export const DEFAULT_STREAM_URL = 'ws://localhost:3200/api/stream';

export interface Measurement {
  time: string;
  target: string;
  responseMs: number;
  status: number | null;
  ok: boolean;
  chaos: 'spike' | 'slowdown' | 'outage' | null;
  error: string | null;
}

export interface MyDataSourceOptions extends DataSourceJsonData {
  streamUrl?: string;
}
