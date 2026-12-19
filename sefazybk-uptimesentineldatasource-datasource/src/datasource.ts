import { getBackendSrv, isFetchError } from '@grafana/runtime';
import {
  CoreApp,
  LoadingState,
  DataQueryRequest,
  DataQueryResponse,
  DataSourceApi,
  DataSourceInstanceSettings,
  createDataFrame,
  FieldDTO,
  FieldType,
} from '@grafana/data';
import { Observable, from, lastValueFrom } from 'rxjs';
import { startLive } from './liveStream';

import { MyQuery, MyDataSourceOptions, DEFAULT_QUERY, DEFAULT_STREAM_URL, Measurement } from './types';

export class DataSource extends DataSourceApi<MyQuery, MyDataSourceOptions> {
  private readonly baseUrl: string;
  private readonly streamUrl: string;

  constructor(instanceSettings: DataSourceInstanceSettings<MyDataSourceOptions>) {
    super(instanceSettings);
    this.baseUrl = instanceSettings.url ?? '';
    this.streamUrl = instanceSettings.jsonData?.streamUrl?.trim() || DEFAULT_STREAM_URL;
  }

  getDefaultQuery(_: CoreApp): Partial<MyQuery> {
    return DEFAULT_QUERY;
  }

  query(options: DataQueryRequest<MyQuery>): Observable<DataQueryResponse> {
    const queries = options.targets.filter((query) => !query.hide);
    const liveQueries = queries.filter((query) => query.live);
    const endsAtNow = options.range.raw?.to === 'now';

    if (!endsAtNow || liveQueries.length === 0) {
      return from(this.queryHistory(options));
    }

    const windowMs = options.range.to.valueOf() - options.range.from.valueOf();

    return new Observable<DataQueryResponse>((subscriber) => {
      const staticQueries = queries.filter((query) => !query.live);
      let staticRows: Measurement[] = [];
      let liveRows: Measurement[] = [];
      let isConnected = false;

      const emit = () => {
        if (subscriber.closed) {
          return;
        }

        const frames = queries.map((query) => {
          const frame = toDataFrame(query, query.live ? liveRows : staticRows);

          if (query.live) {
            frame.meta = {
              ...frame.meta,
              custom: {
                live: isConnected,
                updatedAt: Date.now(),
              },
            };
          }

          return frame;
        });

        subscriber.next({
          data: frames,
          key: 'uptime-sentinel-live',
          state: isConnected ? LoadingState.Streaming : LoadingState.Done,
        });
      };

      if (staticQueries.length > 0) {
        const params = new URLSearchParams({
          from: String(options.range.from.valueOf()),
          to: String(options.range.to.valueOf()),
        });

        this.request<Measurement[]>(`/api/measurements?${params}`)
          .then((rows) => {
            staticRows = rows;
            emit();
          })
          .catch((err) => {
            subscriber.error(new Error(describeError(err)));
          });
      }

      return startLive(
        this.streamUrl,
        windowMs,
        async (fromMs, toMs) => {
          const params = new URLSearchParams({
            from: String(fromMs),
            to: String(toMs),
          });

          return this.request<Measurement[]>(`/api/measurements?${params}`);
        },
        (rows, connected) => {
          liveRows = rows;
          isConnected = connected;
          emit();
        }
      );
    });
  }

  private async queryHistory(options: DataQueryRequest<MyQuery>): Promise<DataQueryResponse> {
    const queries = options.targets.filter((query) => !query.hide);
    if (queries.length === 0) {
      return { data: [] };
    }

    const params = new URLSearchParams({
      from: String(options.range.from.valueOf()),
      to: String(options.range.to.valueOf()),
    });

    let measurements: Measurement[];
    try {
      measurements = await this.request<Measurement[]>(`/api/measurements?${params}`);
    } catch (err) {
      throw new Error(describeError(err));
    }

    return { data: queries.map((query) => toDataFrame(query, measurements)) };
  }

  /**
   * "Save & test" düğmesi: API'ye ulaşılabiliyor mu?
   */
  async testDatasource() {
    if (!this.baseUrl) {
      return { status: 'error', message: 'Please enter the API URL, e.g. http://host.docker.internal:3200' };
    }
    try {
      const health = await this.request<{ status: string }>('/api/health');
      if (health?.status === 'ok') {
        return { status: 'success', message: 'Connected to the Uptime Sentinel API' };
      }
      return { status: 'error', message: 'Unexpected response from /api/health' };
    } catch (err) {
      return { status: 'error', message: describeError(err) };
    }
  }

  private async request<T>(path: string): Promise<T> {
    const response = await lastValueFrom(
      getBackendSrv().fetch<T>({
        url: `${this.baseUrl}${path}`,
        showErrorAlert: false, // hatayı kendimiz anlaşılır şekilde gösteriyoruz
      })
    );
    return response.data;
  }
}

/**
 * API'den gelen kayıtları Grafana'nın tablo biçimine çevirir.
 */
function toDataFrame(query: MyQuery, measurements: Measurement[]) {
  const target = query.target?.trim() || DEFAULT_QUERY.target!;
  const rows = measurements.filter((row) => row.target === target);

  const fields: FieldDTO[] = [
    { name: 'time', type: FieldType.time, values: rows.map((r) => Date.parse(r.time)) },
    { name: 'responseMs', type: FieldType.number, values: rows.map((r) => r.responseMs), config: { unit: 'ms' } },
    { name: 'ok', type: FieldType.boolean, values: rows.map((r) => r.ok) },
    { name: 'status', type: FieldType.number, values: rows.map((r) => r.status) },
    { name: 'error', type: FieldType.string, values: rows.map((r) => r.error ?? '') },
  ];

  if (query.includeLabels ?? true) {
    fields.push({ name: 'chaos', type: FieldType.string, values: rows.map((r) => r.chaos ?? '') });
  }

  return createDataFrame({ refId: query.refId, name: target, fields });
}

/**
 * Hataları kullanıcının anlayacağı mesajlara çevirir.
 */
function describeError(err: unknown): string {
  if (isFetchError(err)) {
    if (err.status === 502 || err.status === 503 || err.status === 504) {
      return 'Grafana could not reach the Uptime Sentinel API. Is sentinel.mjs running?';
    }
    const detail = err.data?.error;
    if (typeof detail === 'string') {
      return `API error (${err.status}): ${detail}`;
    }
    return `Request failed (${err.status}${err.statusText ? ' ' + err.statusText : ''})`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'Unknown error while contacting the Uptime Sentinel API';
}
