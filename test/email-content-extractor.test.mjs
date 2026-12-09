import assert from 'node:assert/strict';
import test from 'node:test';
import { EmailContentExtractor } from '../server/email-content-extractor.ts';

function multipart(fields) {
  const parts = Object.entries(fields).map(([name, value]) =>
    '--sampleBoundary\r\nContent-Disposition: form-data; name="' + name + '"\r\n\r\n' + value + '\r\n'
  );
  return parts.join('') + '--sampleBoundary--\r\n';
}

test('extracts a message while keeping its content out of diagnostics', (t) => {
  const logs = [];
  for (const method of ['log', 'warn']) {
    t.mock.method(console, method, (...args) => logs.push(args.join(' ')));
  }
  const fields = {
    from: 'Example <reader@example.test>',
    subject: 'Synthetic subject marker',
    text: 'Synthetic private message for the parsing fixture.'
  };
  const result = EmailContentExtractor.extractFromMultipart(multipart(fields));
  assert.equal(result.sender, 'reader@example.test');
  assert.equal(result.subject, fields.subject);
  assert.equal(result.content, fields.text);
  for (const marker of [result.sender, result.subject, result.content]) {
    assert.ok(!logs.join('\n').includes(marker), 'A private message field was logged');
  }
});

test('reads the envelope when the form has no sender field', (t) => {
  t.mock.method(console, 'log', () => {});
  const result = EmailContentExtractor.extractFromMultipart(multipart({
    envelope: JSON.stringify({ from: 'fallback@example.test' }),
    plain: 'An ordinary plaintext reply.'
  }));
  assert.equal(result.sender, 'fallback@example.test');
  assert.equal(result.subject, 'No Subject');
  assert.equal(result.content, 'An ordinary plaintext reply.');
});
