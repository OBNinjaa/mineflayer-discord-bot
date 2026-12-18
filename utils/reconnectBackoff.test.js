const assert = require('node:assert/strict');
const test = require('node:test');
const createReconnectBackoff = require('./reconnectBackoff.js');

test('increases retry delays up to the configured maximum', () => {
  const getNextDelay = createReconnectBackoff({
    initialDelayMs: 100,
    maxDelayMs: 400,
    stableConnectionMs: 1000,
  });

  assert.deepEqual([getNextDelay(), getNextDelay(), getNextDelay(), getNextDelay()], [100, 200, 400, 400]);
});

test('resets retry delay after a stable connection', () => {
  const getNextDelay = createReconnectBackoff({
    initialDelayMs: 100,
    maxDelayMs: 400,
    stableConnectionMs: 1000,
  });

  getNextDelay();
  getNextDelay();

  assert.equal(getNextDelay(1000), 100);
});
