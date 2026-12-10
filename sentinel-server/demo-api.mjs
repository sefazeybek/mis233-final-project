import { createServer } from 'node:http';

const PORT = 3100;

// Servisin anlık durumu
const state = {
  slowMs: 0,  // süren yavaşlama (0 = kapalı)
  spikeMs: 0, // sadece bir sonraki isteğe eklenecek gecikme
};

// Bizim başlattığımız arızaların kaydı (doğru cevaplar)
const events = [];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const normalJitter = () => 20 + Math.floor(Math.random() * 40); // 20–59 ms

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

function readMs(url, fallback) {
  const ms = Number(url.searchParams.get('ms') ?? fallback);
  return Number.isFinite(ms) && ms > 0 && ms <= 10000 ? ms : null;
}

function closeOpenSlowdown() {
  const open = events.find((e) => e.type === 'slowdown' && !e.endedAt);
  if (open) open.endedAt = new Date().toISOString();
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method !== 'GET') {
    return sendJson(response, 405, { error: 'Only GET is supported' });
  }

  switch (url.pathname) {
        case '/health': {
      const slowMs = state.slowMs;
      const spikeMs = state.spikeMs;
      state.spikeMs = 0;

      const delayMs = normalJitter() + slowMs + spikeMs;
      let chaos = null;
      if (slowMs > 0) {
        chaos = 'slowdown';
      } else if (spikeMs > 0) {
        chaos = 'spike';
      }

      await sleep(delayMs);
      return sendJson(response, 200, { status: 'ok', delayMs, chaos });
    }

    case '/chaos/spike': {
      const ms = readMs(url, 1500);
      if (ms === null) return sendJson(response, 400, { error: 'ms must be between 1 and 10000' });
      state.spikeMs = ms;
      events.push({ type: 'spike', startedAt: new Date().toISOString(), ms });
      return sendJson(response, 200, { message: `Next request will be ${ms} ms slower` });
    }

    case '/chaos/slow': {
      const ms = readMs(url, 1200);
      if (ms === null) return sendJson(response, 400, { error: 'ms must be between 1 and 10000' });
      closeOpenSlowdown();
      state.slowMs = ms;
      events.push({ type: 'slowdown', startedAt: new Date().toISOString(), ms });
      return sendJson(response, 200, { message: `Slowdown started: +${ms} ms` });
    }

    case '/chaos/reset': {
      state.slowMs = 0;
      state.spikeMs = 0;
      closeOpenSlowdown();
      return sendJson(response, 200, { message: 'Back to normal' });
    }

    case '/chaos/events':
      return sendJson(response, 200, events);

    default:
      return sendJson(response, 404, { error: 'Not found' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Demo API hazır: http://127.0.0.1:${PORT}/health`);
});