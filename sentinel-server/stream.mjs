import { WebSocket, WebSocketServer } from 'ws';

const HEARTBEAT_MS = 30_000;

export function createMeasurementStream(server) {
  const wss = new WebSocketServer({
    server,
    path: '/api/stream',
    maxPayload: 64 * 1024,
  });

  wss.on('connection', (socket) => {
    socket.isAlive = true;

    socket.on('pong', () => {
      socket.isAlive = true;
    });

    socket.on('error', (error) => {
      console.error('WebSocket client error:', error.message);
    });
  });

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.isAlive) {
        socket.terminate();
        continue;
      }

      if (socket.readyState === WebSocket.OPEN) {
        socket.isAlive = false;
        socket.ping();
      }
    }
  }, HEARTBEAT_MS);

  heartbeat.unref();

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  function broadcast(record) {
    const message = JSON.stringify(record);

    for (const socket of wss.clients) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(message);
      }
    }
  }

  return { broadcast, wss };
}
