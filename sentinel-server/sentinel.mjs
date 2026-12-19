import { appendFile, mkdir } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { broadcast } from './api.mjs';
const targetUrl = 'http://127.0.0.1:3100/health';
const intervalMs = 2000;
const timeoutMs = 5000;

const dataDir = new URL('./data/', import.meta.url);
const outputFile = new URL('measurements.jsonl', dataDir);
await mkdir(dataDir, { recursive: true });

async function measure() {
  const time = new Date().toISOString();
  const start = performance.now();
  let status = null;
  let ok = false;
  let chaos = null;
  let error = null;

  try {
    const response = await fetch(targetUrl, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    status = response.status;
    const body = await response.json();
    chaos = body.chaos ?? null;
    ok = response.ok;
  } catch (cause) {
    error = cause.name === 'TimeoutError' ? 'timeout' : cause.message;
  }

  const responseMs = Math.round(performance.now() - start);
  const record = { time, target: 'demo-api', responseMs, status, ok, chaos, error };
  await appendFile(outputFile, JSON.stringify(record) + '\n');
  broadcast(record);
  console.log(JSON.stringify(record));
}

while (true) {
  const start = performance.now();
  await measure();
  await wait(Math.max(0, intervalMs - (performance.now() - start)));
}
