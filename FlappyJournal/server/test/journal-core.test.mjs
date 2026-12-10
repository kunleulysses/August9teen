import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { after, before, test } from 'node:test';

let child;
let origin;
before(async () => {
  child = spawn(process.execPath, [fileURLToPath(new URL('../journal-core.mjs', import.meta.url))], {
    env: { CORE_HOST: '127.0.0.1', CONSCIOUSNESS_CONVERSATIONS_PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const lines = createInterface({ input: child.stdout });
  try {
    for await (const line of lines) {
      const match = /^Journal core listening on 127\.0\.0\.1:(\d+)$/.exec(line);
      if (match) { origin = 'http://127.0.0.1:' + match[1]; break; }
    }
  } finally {
    lines.close();
  }
  assert.ok(origin, 'core must start before testing');
}, { timeout: 5000 });

after(async () => {
  if (child && child.exitCode === null && child.signalCode === null) {
    const exit = once(child, 'exit');
    child.kill();
    await exit;
  }
});

function analyze(text) {
  return fetch(origin + '/context', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
}

test('readiness represents the three loaded journal modules', async () => {
  const response = await fetch(origin + '/status');
  assert.equal(response.status, 200);
  const status = await response.json();
  assert.equal(status.mode, 'journal');
  assert.equal(status.ready, true);
  assert.deepEqual(status.modules.map(m => [m.name, m.ready]), [
    ['mathematical-context', true], ['emotional-context', true], ['bayesian-context', true]
  ]);
  const health = await fetch(origin + '/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'healthy');
});

test('uses the historical keyword classifier independently for each journal entry', async () => {
  const first = await analyze('I am happy and excited');
  const second = await analyze('I feel worried');
  const third = await analyze('The apartment has a window.');
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { method: 'keyword', primaryEmotion: 'joy', detectedEmotions: { joy: 1 } });
  const analysis = await second.json();
  assert.equal(analysis.detectedEmotions.fear, 0.5);
  assert.equal(analysis.detectedEmotions.empathy, 0.5);
  assert.deepEqual(await third.json(), { method: 'keyword', primaryEmotion: 'neutral', detectedEmotions: {} });
});

test('rejects an empty or oversized entry', async () => {
  assert.equal((await analyze('  ')).status, 400);
  assert.equal((await analyze('x'.repeat(128 * 1024))).status, 413);
});
