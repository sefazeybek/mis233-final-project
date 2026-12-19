import { startLive } from './liveStream';
import type { Measurement } from './types';

class MockSocket {
  static instances: MockSocket[] = [];

  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;

  close = jest.fn();

  constructor(public url: string) {
    MockSocket.instances.push(this);
  }
}

describe('WebSocket live measurements', () => {
  const originalSocket = window.WebSocket;
  const url = 'ws://localhost:3200/api/stream';

  let stop: (() => void) | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
    MockSocket.instances = [];
    window.WebSocket = MockSocket as unknown as typeof WebSocket;
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
    window.WebSocket = originalSocket;
    jest.useRealTimers();
  });

  it('opens a connection to the configured stream URL', () => {
    const history = jest.fn().mockResolvedValue([]);
    const update = jest.fn();

    stop = startLive(url, 60000, history, update);

    expect(MockSocket.instances).toHaveLength(1);
    expect(MockSocket.instances[0].url).toBe(url);
  });

  it('receives a live measurement and marks the connection active', () => {
    const history = jest.fn().mockResolvedValue([]);
    const update = jest.fn();

    stop = startLive(url, 60000, history, update);

    const socket = MockSocket.instances[0];
    socket.onopen?.();

    const record: Measurement = {
      time: new Date().toISOString(),
      target: 'demo-api',
      responseMs: 42,
      status: 200,
      ok: true,
      chaos: null,
      error: null,
    };

    socket.onmessage?.({ data: JSON.stringify(record) });

    expect(update).toHaveBeenCalledWith([record], true);
  });

  it('reconnects after an unexpected disconnection', () => {
    const history = jest.fn().mockResolvedValue([]);
    const update = jest.fn();

    stop = startLive(url, 60000, history, update);

    MockSocket.instances[0].onclose?.();

    expect(update).toHaveBeenCalledWith([], false);

    jest.advanceTimersByTime(999);
    expect(MockSocket.instances).toHaveLength(1);

    jest.advanceTimersByTime(1);
    expect(MockSocket.instances).toHaveLength(2);
  });

  it('closes the socket and stops reconnecting after unsubscribe', () => {
    const history = jest.fn().mockResolvedValue([]);
    const update = jest.fn();

    stop = startLive(url, 60000, history, update);

    const socket = MockSocket.instances[0];

    stop();
    stop = undefined;

    expect(socket.close).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(30000);

    expect(MockSocket.instances).toHaveLength(1);
    expect(jest.getTimerCount()).toBe(0);
  });
});
