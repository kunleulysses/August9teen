import assert from 'node:assert/strict';
import WebSocket from 'ws';

const http = new URL(process.argv[2] || 'http://127.0.0.1:5005');
const ws = new URL(process.argv[3] || 'ws://127.0.0.1:3002');
if (![http, ws].every(url => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
  throw new Error('Run the smoke check against local services');
}

const health = await fetch(new URL('/health', http), { signal: AbortSignal.timeout(5000) });
assert.equal(health.status, 200);
assert.equal((await health.json()).ready, true);
const status = await (await fetch(new URL('/status', http), { signal: AbortSignal.timeout(5000) })).json();
assert.equal(status.mode, 'historical');
assert.equal(status.consciousnessReady, true);
assert.equal(status.ready, true);
assert.equal(status.modules.length, 3);
assert.ok(status.modules.every(module => module.ready));
const response = await fetch(new URL('/context', http), {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ text: 'I am happy and excited' }),
  signal: AbortSignal.timeout(5000)
});
assert.equal(response.status, 200);
assert.deepEqual(await response.json(), { method: 'keyword', primaryEmotion: 'joy', detectedEmotions: { joy: 1 } });
let localChat = false;
const count = await new Promise((resolve, reject) => {
  const headers = process.env.CORE_WS_TOKEN ? { Authorization: 'Bearer ' + process.env.CORE_WS_TOKEN } : {};
  let counts;
  const client = new WebSocket(ws, { headers });
  const timer = setTimeout(() => { client.terminate(); reject(new Error('Control query timed out')); }, 5000);
  client.on('error', reject);
  client.on('close', () => { clearTimeout(timer); reject(new Error('Control socket closed before responding')); });
  client.on('message', data => {
    try {
      const frame = JSON.parse(data);
      if (frame.type === 'unified_connection_established') {
        client.send(JSON.stringify({type: 'consciousness_query'}));
      } else if (frame.type === 'consciousness_response') {
        assert.ok(frame.modules.length && frame.services.length && frame.architect4.length);
        counts = { modules: frame.modules.length, services: frame.services.length, architect4: frame.architect4.length };
        if (status.offline) {
          client.send(JSON.stringify({ type: 'chat', content: 'I enjoyed a quiet walk.', requestId: 'first' }));
        } else {
          resolve(counts);
          client.close();
        }
      } else if (frame.type === 'response' && ['first', 'repeat'].includes(frame.requestId)) {
        assert.equal(frame.metadata.synthesisMetadata.model, 'local');
        assert.ok(frame.content.includes('quiet walk'));
        if (frame.requestId === 'first') {
          assert.equal(frame.metadata.cached, false);
          client.send(JSON.stringify({ type: 'chat', content: 'I enjoyed a quiet walk.', requestId: 'repeat' }));
        } else {
          assert.equal(frame.metadata.cached, true);
          localChat = true;
          resolve(counts);
          client.close();
        }
      }
    } catch (error) { client.terminate(); reject(error); }
  });
});
console.log(JSON.stringify({ ready: true, mode: status.mode, journalModules: status.modules.length, controlQuery: count, localChat }));
