import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createInventory } from './service.mjs';

const inventory = createInventory({ beforeCommit: () => delay(40) });
const server = http.createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'GET' && req.url === '/health') return send(200, { status: 'ok' });
  if (req.method === 'GET' && req.url === '/inventory') return send(200, inventory.snapshot());
  if (req.method === 'POST' && req.url === '/reservations') {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 16384) return send(413, { error: 'body_too_large' });
    }
    try {
      const body = JSON.parse(raw);
      const result = await inventory.reserve({ key: req.headers['idempotency-key'], sku: body?.sku, quantity: body?.quantity });
      const { status, ...payload } = result;
      return send(status, payload);
    } catch { return send(400, { error: 'invalid_request' }); }
  }
  send(404, { error: 'not_found' });
});
server.listen(3210, '127.0.0.1', () => console.log('Local API ready at http://127.0.0.1:3210. Stop with Ctrl+C.'));
