import { createServer } from 'node:http';
import { handleJournalContext, journalStatus, send } from './journal-context.mjs';

async function handle(req, res) {
  if (req.method === 'POST' && req.url === '/context') return handleJournalContext(req, res);
  if (req.method === 'GET' && (req.url === '/status' || req.url === '/health')) {
    const status = journalStatus();
    const payload = req.url === '/status' ? status : {
      service: status.service, status: status.ready ? 'healthy' : 'starting', ready: status.ready
    };
    return send(res, status.ready ? 200 : 503, payload);
  }
  return send(res, 404, { error: 'Unknown route' });
}

const port = Number(process.env.CONSCIOUSNESS_CONVERSATIONS_PORT ?? '5005');
const host = process.env.CORE_HOST || '127.0.0.1';
const server = createServer({ requestTimeout: 10000 }, (req, res) => {
  handle(req, res).catch(() => {
    if (!res.headersSent && !res.destroyed) send(res, 500, { error: 'Request failed' });
  });
});

server.listen(port, host, () => console.log(`Journal core listening on ${host}:${server.address().port}`));
