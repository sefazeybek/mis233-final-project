import { access } from 'node:fs/promises';
import { createMeasurementStream } from './stream.mjs';
import { createServer } from 'node:http';
import { readMeasurements } from './read-measurements.mjs';

const API_PORT = 3200;
const DEFAULT_RANGE_MS = 15 * 60 * 1000; // zaman verilmezse son 15 dakika

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function sendJson(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', ...CORS_HEADERS });
  response.end(JSON.stringify(data));
}

function readTimestamp(params, key, fallback) {
  const value = params.get(key);
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) return NaN;
  return Number(value);
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://127.0.0.1:${API_PORT}`);

    if (request.method === 'OPTIONS') {
      response.writeHead(204, CORS_HEADERS);
      return response.end();
    }
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET, OPTIONS');
      return sendJson(response, 405, { error: 'Only GET is supported' });
    }

    if (url.pathname === '/experiment/api/health') {
      try {
        await access(new URL('./datasets/ai-experiment.jsonl', import.meta.url));
        return sendJson(response, 200, { status: 'ok' });
      } catch {
        return sendJson(response, 503, { error: 'Experiment dataset unavailable' });
      }
    }

    if (url.pathname === '/api/health') {
      return sendJson(response, 200, { status: 'ok' });
    }

    const experiment = url.pathname === '/experiment/api/measurements';
    if (!experiment && url.pathname !== '/api/measurements') {
      return sendJson(response, 404, { error: 'Not found' });
    }

    const now = Date.now();
    const from = readTimestamp(url.searchParams, 'from', now - DEFAULT_RANGE_MS);
    const to = readTimestamp(url.searchParams, 'to', now);

    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from > to) {
      return sendJson(response, 400, { error: 'Invalid time range' });
    }

    const records = await readMeasurements(from, to, experiment);
    return sendJson(response, 200, records);
  } catch (error) {
    console.error(error);
    return sendJson(response, 500, { error: 'Could not read measurements' });
  }
});

export const { broadcast } = createMeasurementStream(server);

server.listen(API_PORT, '0.0.0.0', () => {
  console.log(`Ölçüm API hazır: http://127.0.0.1:${API_PORT}/api/measurements`);
});
