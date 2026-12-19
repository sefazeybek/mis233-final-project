import { DataSourceJsonData } from '@grafana/data';
import { DataQuery } from '@grafana/schema';

export interface MyQuery extends DataQuery {
  target?: string;
  includeLabels?: boolean;
}

export const DEFAULT_QUERY: Partial<MyQuery> = {
  target: 'demo-api',
  includeLabels: true,
};

export interface Measurement {
  time: string;
  target: string;
  responseMs: number;
  status: number | null;
  ok: boolean;
  chaos: 'spike' | 'slowdown' | 'outage' | null;
  error: string | null;
}

export type MyDataSourceOptions = DataSourceJsonData;
