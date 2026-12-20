import { FUTURE_TOLERANCE_MS, liveWindow, mergeMeasurements } from './mergeMeasurements';
import type { Measurement } from './types';

type History = (from: number, to: number) => Promise<Measurement[]>;

export function startLive(
  url: string,
  windowMs: number,
  history: History,
  update: (rows: Measurement[], connected: boolean) => void
) {
  let rows: Measurement[] = [];
  let socket: WebSocket | undefined;
  let retry: number | undefined;
  let watchdog: number | undefined;
  let attempts = 0;
  let stopped = false;
  let connected = false;
  let coveredUntil = 0;
  let needsHistory = true;
  let fetching = false;
  let pending = false;

  function publish(incoming: Measurement[]) {
    const now = Date.now();
    const { fromMs, toMs } = liveWindow(now, windowMs);
    rows = mergeMeasurements(rows, incoming, fromMs, toMs);
    update(rows, connected);
  }

  async function syncHistory() {
    if (fetching) {
      pending = true;
      return;
    }
    fetching = true;
    const end = Date.now();
    const start = Math.max(end - windowMs, coveredUntil - 6000);
    try {
      const data = await history(start, end + FUTURE_TOLERANCE_MS);
      if (!stopped) {
        coveredUntil = end;
        needsHistory = false;
        publish(data);
      }
    } catch {
      needsHistory = true;
    } finally {
      fetching = false;
      if (pending && !stopped) {
        pending = false;
        void syncHistory();
      }
    }
  }

  function disconnect() {
    window.clearTimeout(watchdog);
    const old = socket;
    socket = undefined;
    old?.close();
    if (stopped) {
      return;
    }
    connected = false;
    update(rows, false);
    void syncHistory();
    const delay = attempts === 0 ? 1000 : attempts === 1 ? 2000 : 5000;
    attempts = Math.min(attempts + 1, 3);
    retry = window.setTimeout(connect, delay);
  }

  function armTimeout() {
    window.clearTimeout(watchdog);
    watchdog = window.setTimeout(disconnect, 12000);
  }

  function connect() {
    if (stopped) {
      return;
    }
    try {
      const ws = new WebSocket(url);
      socket = ws;
      watchdog = window.setTimeout(disconnect, 4000);
      ws.onopen = () => {
        if (socket === ws) {
          armTimeout();
          void syncHistory();
        }
      };
      ws.onmessage = (event) => {
        if (socket !== ws || typeof event.data !== 'string') {
          return;
        }
        let row: Measurement;
        try {
          row = JSON.parse(event.data);
        } catch {
          return;
        }
        if (
          !row ||
          typeof row.time !== 'string' ||
          !Number.isFinite(Date.parse(row.time)) ||
          typeof row.target !== 'string' ||
          !Number.isFinite(row.responseMs) ||
          typeof row.ok !== 'boolean'
        ) {
          return;
        }
        attempts = 0;
        connected = true;
        armTimeout();
        publish([row]);
      };
      const onFailure = () => {
        if (socket === ws) {
          disconnect();
        }
      };
      ws.onerror = onFailure;
      ws.onclose = onFailure;
    } catch {
      disconnect();
    }
  }

  connect();
  const check = window.setInterval(() => {
    if (!connected || needsHistory) {
      void syncHistory();
    }
  }, 5000);

  return () => {
    stopped = true;
    window.clearTimeout(retry);
    window.clearInterval(check);
    disconnect();
  };
}
