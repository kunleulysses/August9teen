import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previousTurns } from '../../FlappyJournal/server/conversation-context.mjs';

test('connection context is private, bounded and ordered before the current turn', () => {
  const first = {}, second = {};
  assert.deepEqual(previousTurns(first, 'private'), []);
  assert.deepEqual(previousTurns(second, 'other'), []);
  assert.deepEqual(previousTurns(first, 'next'), [{ summary: 'private' }]);
  assert.deepEqual(previousTurns(null, 'anonymous'), []);
  for (let i = 0; i < 9; i++) previousTurns(first, String(i));
  const prior = previousTurns(first, 'x'.repeat(3000));
  assert.deepEqual(prior.map(turn => turn.summary), ['1','2','3','4','5','6','7','8']);
  assert.equal(previousTurns(first, 'done').at(-1).summary.length, 2048);
  assert.deepEqual(previousTurns(second, 'read'), [{ summary: 'other' }]);
});
