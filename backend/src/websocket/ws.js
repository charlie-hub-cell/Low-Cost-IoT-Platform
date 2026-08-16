const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { setBroadcaster } = require('../utils/alerts');

function attachWebSocket(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (socket, req) => {
    // Auth via ?token=... query param (browser WS API can't set headers)
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');
    try {
      jwt.verify(token, config.jwtSecret);
    } catch {
      socket.close(4001, 'unauthorized');
      return;
    }

    socket.send(JSON.stringify({ channel: 'connected', data: { ok: true } }));

    socket.on('error', () => {});
  });

  function broadcast(message) {
    const payload = JSON.stringify(message);
    wss.clients.forEach((client) => {
      if (client.readyState === client.OPEN) client.send(payload);
    });
  }

  setBroadcaster(broadcast);
  return { wss, broadcast };
}

module.exports = { attachWebSocket };
