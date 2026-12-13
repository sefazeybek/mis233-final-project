import { DataQueryRequest, DataSourceInstanceSettings, dateTime, FieldType } from '@grafana/data';
import { getBackendSrv } from '@grafana/runtime';
import { of, throwError } from 'rxjs';

import { DataSource } from './datasource';
import { Measurement, MyDataSourceOptions, MyQuery } from './types';
// Use React's test scheduler to avoid open MessagePorts in Jest.
jest.mock('scheduler', () => jest.requireActual('scheduler/unstable_mock'));
jest.mock('@grafana/runtime', () => ({
  ...jest.requireActual('@grafana/runtime'),
  getBackendSrv: jest.fn(),
}));

const mockFetch = jest.fn();

const BASE_URL = '/api/datasources/proxy/uid/uptime-sentinel';

const measurements: Measurement[] = [
  {
    time: '2026-12-10T17:20:00.000Z',
    target: 'demo-api',
    responseMs: 42,
    status: 200,
    ok: true,
    chaos: null,
    error: null,
  },
  {
    time: '2026-12-10T17:20:02.000Z',
    target: 'demo-api',
    responseMs: 1250,
    status: 200,
    ok: true,
    chaos: 'slowdown',
    error: null,
  },
  {
    time: '2026-12-10T17:20:04.000Z',
    target: 'other-api',
    responseMs: 75,
    status: 200,
    ok: true,
    chaos: null,
    error: null,
  },
];

function createRequest(targets: MyQuery[]): DataQueryRequest<MyQuery> {
  return {
    targets,
    range: {
      from: dateTime('2026-12-10T17:15:00.000Z'),
      to: dateTime('2026-12-10T17:30:00.000Z'),
      raw: {
        from: 'now-15m',
        to: 'now',
      },
    },
  } as DataQueryRequest<MyQuery>;
}

describe('Uptime Sentinel DataSource', () => {
  let datasource: DataSource;

  beforeEach(() => {
    mockFetch.mockReset();

    (getBackendSrv as jest.Mock).mockReturnValue({
      fetch: mockFetch,
    });

    mockFetch.mockReturnValue(of({ data: measurements }));

    datasource = new DataSource({
      url: BASE_URL,
      jsonData: {},
    } as DataSourceInstanceSettings<MyDataSourceOptions>);
  });

  it('converts API measurements into a Grafana data frame', async () => {
    const result = await datasource.query(createRequest([{ refId: 'A', target: 'demo-api' }]));

    expect(result.data).toHaveLength(1);

    expect(result.data[0]).toMatchObject({
      refId: 'A',
      name: 'demo-api',
      length: 2,
      fields: [
        {
          name: 'time',
          type: FieldType.time,
          values: [Date.parse(measurements[0].time), Date.parse(measurements[1].time)],
        },
        {
          name: 'responseMs',
          type: FieldType.number,
          values: [42, 1250],
          config: { unit: 'ms' },
        },
        {
          name: 'ok',
          type: FieldType.boolean,
          values: [true, true],
        },
        {
          name: 'status',
          type: FieldType.number,
          values: [200, 200],
        },
        {
          name: 'error',
          type: FieldType.string,
          values: ['', ''],
        },
        {
          name: 'chaos',
          type: FieldType.string,
          values: ['', 'slowdown'],
        },
      ],
    });
  });

  it('returns only measurements for the selected target', async () => {
    const result = await datasource.query(createRequest([{ refId: 'A', target: 'other-api' }]));

    expect(result.data[0]).toMatchObject({
      name: 'other-api',
      length: 1,
      fields: expect.arrayContaining([
        expect.objectContaining({
          name: 'responseMs',
          values: [75],
        }),
      ]),
    });
  });

  it('removes the chaos field when labels are disabled', async () => {
    const result = await datasource.query(
      createRequest([
        {
          refId: 'A',
          target: 'demo-api',
          includeLabels: false,
        },
      ])
    );

    expect(result.data[0].fields).toHaveLength(5);

    expect(result.data[0].fields).not.toContainEqual(expect.objectContaining({ name: 'chaos' }));
  });

  it('handles an empty measurement response', async () => {
    mockFetch.mockReturnValue(of({ data: [] }));

    const result = await datasource.query(createRequest([{ refId: 'A', target: 'demo-api' }]));

    expect(result.data).toHaveLength(1);
    expect(result.data[0].length).toBe(0);
  });

  it('skips hidden queries without sending an API request', async () => {
    const result = await datasource.query(
      createRequest([
        {
          refId: 'A',
          target: 'demo-api',
          hide: true,
        },
      ])
    );

    expect(result.data).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('uses one API request for multiple visible queries', async () => {
    const request = createRequest([
      { refId: 'A', target: 'demo-api' },
      { refId: 'B', target: 'other-api' },
    ]);

    const result = await datasource.query(request);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(result.data).toHaveLength(2);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        url: `${BASE_URL}/api/measurements?from=${request.range.from.valueOf()}&to=${request.range.to.valueOf()}`,
      })
    );

    expect(result.data[0]).toMatchObject({
      refId: 'A',
      length: 2,
    });

    expect(result.data[1]).toMatchObject({
      refId: 'B',
      length: 1,
    });
  });

  it('returns a helpful message when the API is unreachable', async () => {
    mockFetch.mockReturnValue(
      throwError(() => ({
        status: 502,
        statusText: 'Bad Gateway',
        data: { message: 'Bad Gateway' },
      }))
    );

    const result = await datasource.testDatasource();

    expect(result.status).toBe('error');
    expect(result.message).toContain('Is sentinel.mjs running?');
  });
});
