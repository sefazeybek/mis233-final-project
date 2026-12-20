import { mkdir, writeFile } from 'node:fs/promises';

const API = 'http://127.0.0.1:3100';
const STREAM = 'ws://127.0.0.1:3200/api/stream';
const replication = process.argv.includes('--replication');
const SEED = replication ? 2332027 : 2332026;

let seed = SEED;

function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function integer(min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

function shuffle(items) {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = integer(0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

const scenarios = [];

for (let block = 0; block < 5; block++) {
  scenarios.push(...shuffle([
    'spike',
    'spike',
    'double-spike',
    'slowdown',
    'slowdown',
    'short-slowdown',
    'outage',
  ]));
}

const directory = new URL('./datasets/', import.meta.url);
const filename = replication
  ? 'ai-replication.jsonl'
  : 'ai-experiment.jsonl';

const output = new URL(filename, directory);

await mkdir(directory, { recursive: true });

const records = [];
const queue = [];

let waiting;
let failure;
let socket;
let stopping = false;

async function command(path) {
  const response = await fetch(API + path, {
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${path}`);
  }

  return response.json();
}

function fail(error) {
  failure = error;
  if (waiting) {
    waiting.reject(error);
    waiting = undefined;
  }
}

function nextMeasurement() {
  if (failure) {
    return Promise.reject(failure);
  }

  if (queue.length) {
    return Promise.resolve(queue.shift());
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting = undefined;
      reject(new Error('No measurement received for 15 seconds'));
    }, 15000);

    waiting = {
      resolve(record) {
        clearTimeout(timer);
        resolve(record);
      },
      reject(error) {
        clearTimeout(timer);
        reject(error);
      },
    };
  });
}

async function connect() {
  socket = new WebSocket(STREAM);

  socket.addEventListener('message', (event) => {
    const record = JSON.parse(event.data);

    if (record.target !== 'demo-api') return;

    if (waiting) {
      const current = waiting;
      waiting = undefined;
      current.resolve(record);
    } else {
      queue.push(record);
    }
  });

  socket.addEventListener('close', () => {
    if (!stopping) fail(new Error('WebSocket disconnected'));
  });

  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => {
      reject(new Error('Could not connect to the measurement stream'));
    }, { once: true });
  });
}

async function collect(count, expected) {
  for (let i = 0; i < count; i++) {
    const record = await nextMeasurement();

    records.push(record);

    if (record.chaos !== expected) {
      throw new Error(
        `Expected ${expected}, received ${record.chaos}`
      );
    }

    if (expected === 'outage') {
      if (record.ok || record.status !== 503) {
        throw new Error('Expected HTTP 503 during outage');
      }
    } else if (!record.ok) {
      throw new Error('Unexpected failed request');
    }
  }
}

async function runScenario(kind) {
  await collect(integer(12, 18), null);

  if (kind === 'spike' || kind === 'double-spike') {
    const count = kind === 'spike' ? 1 : 2;

    for (let i = 0; i < count; i++) {
      const delay = integer(1100, 1650);
      await command(`/chaos/spike?ms=${delay}`);
      await collect(1, 'spike');
    }
  } else if (kind === 'outage') {
    await command('/chaos/outage');
    await collect(integer(3, 7), 'outage');
  } else {
    const delay = integer(1050, 1650);
    const count = kind === 'short-slowdown' ? 2 : integer(4, 9);

    await command(`/chaos/slow?ms=${delay}`);
    await collect(count, 'slowdown');
  }

  await command('/chaos/reset');
}

async function cleanup() {
  stopping = true;
  socket?.close();

  try {
    await command('/chaos/reset');
  } catch (error) {
    console.error('Could not reset the demo API:', error.message);
  }
}

process.once('SIGINT', async () => {
  console.log('\nExperiment interrupted.');
  await cleanup();
  process.exit(130);
});

try {
  await command('/chaos/reset');
  await connect();

  console.log('AI experiment started.');
  console.log('Seed:', SEED);
  console.log('Scenarios:', scenarios.length);
  console.log('Keep the collector and demo API running.');

  await collect(10, null);

  for (const [index, kind] of scenarios.entries()) {
    console.log(
      `[${index + 1}/${scenarios.length}] ${kind} | ${records.length} measurements`
    );

    await runScenario(kind);
  }

  await collect(10, null);

  const text = records.map((row) => JSON.stringify(row)).join('\n') + '\n';

  await writeFile(output, text, {
    encoding: 'utf8',
    flag: 'wx',
  });

  const counts = {};

  for (const record of records) {
    const label = record.chaos ?? 'normal';
    counts[label] = (counts[label] ?? 0) + 1;
  }

  console.log('EXPERIMENT COMPLETED');
  console.log('Measurements:', records.length);
  console.log('First:', records[0].time);
  console.log('Last:', records.at(-1).time);
  console.table(counts);
  console.log('Saved: datasets/' + filename);
} finally {
  await cleanup();
}
