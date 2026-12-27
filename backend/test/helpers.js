// Runs the real app on the in-memory stand-in. dotenv is replaced too, so no
// test can read backend/.env, and connecting to MySQL is an error.
const dotenv = require.resolve('dotenv');
require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => ({}) } };

const mysql = require('mysql2/promise');
mysql.createConnection = async () => { throw new Error('Tests must not connect to MySQL'); };

process.env.JWT_SECRET = 'only-for-tests';
delete process.env.JWT_EXPIRES_IN;
process.env.TRUSTED_PROXIES ??= '0';

const { installStandIn } = require('../standin/db');
const { fillSampleData, SAMPLE } = require('../standin/sample');

// Starts the app with the sample data. Returns the database and a function that
// sends a request and gives back { status, body }.
async function startApp() {
  const db = installStandIn();
  await fillSampleData(db);
  const { app } = require('../index');
  const server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, { token, body, raw, headers } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {})
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body))
    });
    const text = await response.text();
    let parsed;
    try { parsed = JSON.parse(text); } catch { parsed = text; }
    return { status: response.status, body: parsed };
  }

  async function login(email, password = SAMPLE.consumerPassword) {
    const { status, body } = await request('POST', '/api/session', { body: { email, password } });
    if (status !== 200) throw new Error(`Login failed: ${status} ${JSON.stringify(body)}`);
    return body.token;
  }

  return {
    db,
    request,
    freeToken: () => login('free@example.com'),
    premiumToken: () => login('premium@example.com'),
    adminToken: () => login('admin@example.com', SAMPLE.adminPassword),
    login,
    stop: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); })
  };
}

module.exports = { startApp, SAMPLE };
