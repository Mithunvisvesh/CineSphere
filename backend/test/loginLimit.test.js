// The login limit: that it cannot be flooded, and whose address it counts.
const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
process.env.TRUSTED_PROXIES = '1'; // this file only: every test file is its own process
const { startApp } = require('./helpers');
const { mayTry, forget, LIMIT, WAIT } = require('../loginLimit');

const answer = () => ({ set() {}, status() { return this; }, json() {} });
const attempt = (ip, name) => mayTry({ ip }, answer(), name);

test('made-up names and addresses neither remove a count nor block anyone else', () => {
  mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  try {
    for (let i = 0; i < LIMIT; i++) assert.equal(attempt('a', 'victim'), true);
    assert.equal(attempt('a', 'victim'), false);
    for (let i = 0; i < 20000; i++) attempt('a', `made-up ${i}`);
    for (let i = 0; i < 20000; i++) attempt(`address ${i}`, 'x');
    assert.equal(attempt('a', 'victim'), false, 'the count was pushed out');
    assert.equal(attempt('b', 'victim'), true, 'another address is refused');
    for (let i = 0; i < 100; i++) assert.equal(attempt('a', `honest ${i}`), true, 'someone else at the same address is refused');
    for (let i = 0; i < 100; i++) assert.equal(attempt(`new ${i}`, 'honest'), true, 'a new address is refused');

    forget({ ip: 'a' }, 'victim');
    assert.equal(attempt('a', 'victim'), true, 'a right password starts the count again');
    for (let i = 0; i < LIMIT; i++) attempt('a', 'victim');
    assert.equal(attempt('a', 'victim'), false);
    mock.timers.tick(WAIT);
    assert.equal(attempt('a', 'victim'), true, 'the wait does not end');
  } finally {
    mock.timers.reset();
  }
});

test('with TRUSTED_PROXIES=1 each visitor behind the proxy has their own limit', async () => {
  const app = await startApp();
  try {
    const from = (address) => app.request('POST', '/api/session', { headers: { 'X-Forwarded-For': address }, body: { email: 'free@example.com', password: 'Wrong@123' } });
    for (let i = 0; i < LIMIT; i++) assert.equal((await from('203.0.113.1')).status, 401);
    assert.equal((await from('203.0.113.1')).status, 429);
    assert.equal((await from('203.0.113.2')).status, 401);
    // Only the last address was added by the proxy; the ones before it can be made up
    assert.equal((await from('198.51.100.9, 203.0.113.1')).status, 429);
  } finally {
    await app.stop();
  }
});
