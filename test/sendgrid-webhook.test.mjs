import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test, { after, beforeEach } from 'node:test';
import { format } from 'node:util';
import { conversations, conversationService, inbox } from './fixtures/sendgrid-services.mjs';

const handlerURL = new URL('../server/webhook-sendgrid.ts', import.meta.url).href;
const serviceURL = new URL('./fixtures/sendgrid-services.mjs', import.meta.url).href;
const routes = new Map([
  ['./storage', serviceURL],
  ['./conversation-service.js', serviceURL],
  ['./email-content-extractor', new URL('../server/email-content-extractor.ts', import.meta.url).href],
  ['./gmail-content-parser', new URL('../server/gmail-content-parser.ts', import.meta.url).href]
]);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === handlerURL && routes.has(specifier)) {
      return { url: routes.get(specifier), shortCircuit: true };
    }
    return next(specifier, context);
  }
});
after(() => hooks.deregister());
const { handleSendGridWebhook } = await import(handlerURL);
beforeEach(() => { inbox.length = 0; conversations.length = 0; });

const address = 'reader@example.test';
const subject = 'Synthetic subject for a journal';
const message = 'Good morning — a new journal entry.';

async function request(t, contentType, body) {
  const logs = [];
  for (const level of ['log', 'warn', 'error']) {
    t.mock.method(console, level, (...args) => logs.push(format(...args)));
  }
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.value = value; return this; }
  };
  await handleSendGridWebhook({ headers: { 'content-type': contentType }, body }, res);
  return { res, logs: logs.join('\n') };
}

function assertReceived(res) {
  assert.equal(res.statusCode, 200);
  assert.equal(res.value.responseGenerated, true);
  assert.deepEqual(inbox, [{ userId: 7, subject, content: message, type: 'inbound' }]);
  assert.deepEqual(conversations, [{ userId: 7, body: message, saveJournal: false }]);
}

function assertPrivate(logs) {
  for (const privateValue of [address, subject, message, 'fixture-reader']) {
    assert.equal(logs.includes(privateValue), false, 'Diagnostics contained private message data');
  }
}

test('decoded form saves the message and keeps fields out of handler logs', async t => {
  const { res, logs } = await request(t, 'multipart/form-data', { from: address, subject, text: message });
  assertReceived(res);
  assertPrivate(logs);
});

test('a browser-encoded multipart buffer follows the same path as a decoded form', async t => {
  const form = new FormData();
  form.set('from', 'Reader <' + address + '>');
  form.set('subject', subject);
  form.set('text', message);
  const encoded = new Response(form);
  const { res, logs } = await request(t, encoded.headers.get('content-type'), Buffer.from(await encoded.arrayBuffer()));
  assertReceived(res);
  assertPrivate(logs);
});

test('JSON sender and body aliases reach the conversation intact', async t => {
  const { res, logs } = await request(t, 'application/json', { sender: { email: address }, subject, body: message });
  assertReceived(res);
  assertPrivate(logs);
});

test('an empty multipart request returns 400 without recording an email', async t => {
  const { res } = await request(t, 'multipart/form-data', Buffer.alloc(0));
  assert.equal(res.statusCode, 400);
  assert.equal(inbox.length, 0);
  assert.equal(conversations.length, 0);
});

test('unknown recipients leave storage untouched', async t => {
  const { res } = await request(t, 'application/json', { from: 'unknown@example.test', text: message });
  assert.equal(res.statusCode, 404);
  assert.equal(inbox.length, 0);
  assert.equal(conversations.length, 0);
});

test('a response-generation failure preserves the accepted incoming email', async t => {
  t.mock.method(conversationService, 'processMessage', async () => { throw new Error('fixture provider unavailable'); });
  const { res, logs } = await request(t, 'multipart/form-data', { from: address, subject, text: message });
  assert.equal(res.statusCode, 200);
  assert.equal(res.value.responseGenerated, false);
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].content, message);
  assertPrivate(logs);
});

test('malformed multipart cannot create a journal message', async t => {
  const { res } = await request(t, 'multipart/form-data; boundary=missing', Buffer.from('ordinary incomplete form'));
  assert.equal(res.statusCode, 400);
  assert.equal(inbox.length, 0);
});

test('legacy raw multipart uses the Gmail parser without logging the reply', async t => {
  const fields = { from: address, subject, text: message };
  const parts = Object.entries(fields).map(([key, value]) =>
    '--FixtureBoundary\r\nContent-Disposition: form-data; name="' + key + '"\r\n\r\n' + value + '\r\n'
  );
  const { res, logs } = await request(t, 'multipart/form-data', Buffer.from(parts.join('') + '--FixtureBoundary--\r\n'));
  assertReceived(res);
  assertPrivate(logs);
});
