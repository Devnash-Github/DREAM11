import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsSportsLookup } from '../src/chat/router.js';

const history = (text) => [{ role: 'user', parts: [{ text }] }];

test('general questions bypass sports retrieval', () => {
  for (const message of ['Explain JavaScript promises', 'Solve 2x + 4 = 10', 'Help write an email', 'How do eclipses work?', 'How do I match strings in Python?']) {
    assert.equal(needsSportsLookup(message), false, message);
  }
});

test('sports and mixed questions retrieve verified sports data', () => {
  for (const message of ['Show cricket highlights', 'What is the football score today?', 'Who won the 2011 World Cup?', 'Write Python code to display cricket scores']) {
    assert.equal(needsSportsLookup(message), true, message);
  }
  assert.equal(needsSportsLookup('And when is the next one?', history('Show cricket fixtures')), true);
  assert.equal(needsSportsLookup('And explain JavaScript promises', history('Show cricket fixtures')), false);
});
