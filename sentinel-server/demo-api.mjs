import { createServer } from 'node:http';

const PORT = 3100;

// Current state of the monitored service.
const state = {
  slowMs: 0,
  spikeMs: 0,
  outage: false,
};

// History of controlled incidents.
const events = [];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const normalJitter = () => 20 + Math.floor(Math.random() * 40);

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

function readMs(url, fallback) {
  const ms = Number(url.searchParams.get('ms') ?? fallback);
  return Number.isFinite(ms) && ms >= 1 && ms <= 4000 ? ms : null;
}

function closeOpenIncident() {
  const open = events.find(
    (event) =>
      (event.type === 'slowdown' || event.type === 'outage') &&
      !event.endedAt
  );

  if (open) {
    open.endedAt = new Date().toISOString();
  }
}

function resetState() {
  closeOpenIncident();
  state.slowMs = 0;
  state.spikeMs = 0;
  state.outage = false;
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method !== 'GET') {
    return sendJson(response, 405, { error: 'Only GET is supported' });
  }

  switch (url.pathname) {
    case '/health': {
      // An outage returns an immediate HTTP 503 response.
      if (state.outage) {
        return sendJson(response, 503, {
          status: 'unavailable',
          chaos: 'outage',
        });
      }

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

      return sendJson(response, 200, {
        status: 'ok',
        delayMs,
        chaos,
      });
    }

    case '/chaos/spike': {
      const ms = readMs(url, 1500);

      if (ms === null) {
        return sendJson(response, 400, {
          error: 'ms must be between 1 and 4000',
        });
      }

      if (state.outage || state.slowMs > 0) {
        return sendJson(response, 409, {
          error: 'Reset the current incident before injecting a spike',
        });
      }

      state.spikeMs = ms;

      events.push({
        type: 'spike',
        startedAt: new Date().toISOString(),
        ms,
      });

      return sendJson(response, 200, {
        message: `Next request will be ${ms} ms slower`,
      });
    }

    case '/chaos/slow': {
      const ms = readMs(url, 1200);

      if (ms === null) {
        return sendJson(response, 400, {
          error: 'ms must be between 1 and 4000',
        });
      }

      resetState();
      state.slowMs = ms;

      events.push({
        type: 'slowdown',
        startedAt: new Date().toISOString(),
        ms,
      });

      return sendJson(response, 200, {
        message: `Slowdown started: +${ms} ms`,
      });
    }

    case '/chaos/outage': {
      resetState();
      state.outage = true;

      events.push({
        type: 'outage',
        startedAt: new Date().toISOString(),
      });

      return sendJson(response, 200, {
        message: 'Outage started: /health returns HTTP 503',
      });
    }

    case '/chaos/reset': {
      resetState();

      return sendJson(response, 200, {
        message: 'Back to normal',
      });
    }

    case '/chaos/events':
      return sendJson(response, 200, events);

    default:
      return sendJson(response, 404, { error: 'Not found' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Demo API ready: http://127.0.0.1:${PORT}/health`);
});
