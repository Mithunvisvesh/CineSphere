const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { startApp, SAMPLE } = require('./helpers');

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const NEW_USER = { email: 'Asha@Example.com', password: 'Asha@12345', dob: '1999-04-05' };
const MOVIE = {
  Movie_Name: 'Laapataa Ladies', genre: 'Action, Comedy', isPremium: false,
  Booking_Platform: '', OTTs: 'Netflix', Details: 'Two brides are swapped on a train.',
  Poster_URL: 'https://example.com/poster.jpg', actors: ['Nitanshi Goel', 'Tom Hanks', 'tom hanks', ' ']
};
const count = async (table) => (await app.db.query(`SELECT COUNT(*) AS n FROM ${table}`))[0][0].n;
// The app logs database errors on purpose; keep the expected ones out of the test output.
async function quietly(work) {
  const original = console.error;
  console.error = () => {};
  try { return await work(); } finally { console.error = original; }
}

describe('who may call what', () => {
  const consumerOnly = [
    ['GET', '/api/consumers/profile'], ['POST', '/api/payments/create'],
    ['POST', '/api/payments/verify'], ['GET', '/api/payments/status']
  ];
  const adminOnly = [
    ['GET', '/api/admin/movies'], ['GET', '/api/admin/movies/1'], ['POST', '/api/admin/movies'],
    ['PUT', '/api/admin/movies/1'], ['DELETE', '/api/admin/movies/1']
  ];
  const anyLogin = [
    ['GET', '/api/session'], ['PUT', '/api/session/password'], ['GET', '/api/movies'], ['GET', '/api/movies/1'],
    ['GET', '/api/movies/slug/frozen'], ['GET', '/api/actors/movie/1']
  ];

  test('every protected route refuses a visitor and a bad token', async () => {
    const expired = jwt.sign({ consumerId: 1, role: 'consumer' }, process.env.JWT_SECRET, { expiresIn: -1 });
    const forged = jwt.sign({ adminId: 1, role: 'admin' }, 'your_jwt_secret_key');
    const unsigned = jwt.sign({ adminId: 1, role: 'admin' }, null, { algorithm: 'none' });
    for (const [method, path] of [...consumerOnly, ...adminOnly, ...anyLogin]) {
      for (const token of [undefined, 'nonsense', expired, forged, unsigned]) {
        const { status } = await app.request(method, path, { token });
        assert.equal(status, 401, `${method} ${path} with ${token}`);
      }
    }
    assert.equal(await count('Movies'), 34);
  });

  test('consumers cannot use admin routes, and the other way round', async () => {
    const premium = await app.premiumToken();
    const admin = await app.adminToken();
    for (const [method, path] of adminOnly) {
      assert.equal((await app.request(method, path, { token: premium, body: method === 'GET' ? undefined : MOVIE })).status, 403, `${method} ${path}`);
    }
    for (const [method, path] of consumerOnly) {
      assert.equal((await app.request(method, path, { token: admin })).status, 403, `${method} ${path}`);
    }
    assert.equal(await count('Movies'), 34);
  });

  test('unknown API addresses and unreadable JSON get a JSON error', async () => {
    assert.deepEqual(await app.request('GET', '/api/nothing'), { status: 404, body: { error: 'Not found' } });
    const { status, body } = await app.request('POST', '/api/session', { raw: '{oops' });
    assert.equal(status, 400);
    assert.ok(body.error);
  });
});

describe('the website', () => {
  test('serves the homepage folder and nothing else', async () => {
    const home = await app.request('GET', '/');
    assert.equal(home.status, 200);
    assert.match(home.body, /CineSphere/);
    for (const path of ['/backend/index.js', '/../backend/index.js', '/%2e%2e/backend/.env', '/..%2fbackend%2f.env',
      '/backend/.env', '/.env', '/README.md', '/.git/config', '/data/movies.json', '/DATA/movies.json', '/%64ata/movies.json']) {
      assert.notEqual((await app.request('GET', path)).status, 200, path);
    }
  });
});

describe('accounts', () => {
  test('register, then log in with any spelling of the email', async () => {
    const { status, body } = await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, isPremium: true } });
    assert.equal(status, 201);
    assert.equal(body.account.email, 'asha@example.com');
    assert.equal(body.account.dob, '1999-04-05');
    assert.equal(body.account.isPremium, false, 'registering never grants Premium');
    assert.doesNotMatch(JSON.stringify(body), /assword/);

    const session = await app.request('GET', '/api/session', { token: body.token });
    assert.deepEqual(session.body, body.account);

    const token = await app.login('ASHA@example.com', NEW_USER.password);
    assert.equal((await app.request('GET', '/api/consumers/profile', { token })).body.email, 'asha@example.com');

    const [[row]] = await app.db.query('SELECT Password FROM Consumers WHERE Email_ID = ?', ['asha@example.com']);
    assert.match(row.Password, /^\$2/);
  });

  test('refuses a taken email, including the admin one', async () => {
    for (const email of ['free@example.com', 'FREE@example.com', 'admin@example.com']) {
      const { status, body } = await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email } });
      assert.deepEqual([status, body.error], [400, 'Email already registered'], email);
    }
  });

  test('refuses missing or wrong fields', async () => {
    const before = await count('Consumers');
    const year = new Date().getFullYear();
    for (const change of [
      { email: undefined }, { email: 'nope' }, { email: { Email_ID: 1 } }, { email: ['a@b.co'] },
      { password: undefined }, { password: 'short1!' }, { password: 'alllowercase1!' }, { password: 'Aa1!' + 'x'.repeat(80) },
      { dob: undefined }, { dob: '2001-02-30' }, { dob: 'yesterday' }, { dob: `${year}-01-01` }, { dob: '1900-01-01' }
    ]) {
      const { status, body } = await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email: 'new@example.com', ...change } });
      assert.equal(status, 400, JSON.stringify(change));
      assert.ok(body.error);
    }
    assert.equal((await app.request('POST', '/api/consumers/register')).status, 400);
    assert.equal(await count('Consumers'), before);
  });

  test('very long and oddly growing emails are refused at once', async () => {
    const started = Date.now();
    for (const email of [`a@${'.'.repeat(95000)}@`, `a@${'b.'.repeat(45000)}@`, `${'İ'.repeat(250)}@a.b`, `${'a'.repeat(260)}@b.co`]) {
      assert.equal((await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email } })).status, 400);
      for (const kind of ['consumers', 'admin']) {
        assert.equal((await app.request('POST', '/api/session', { body: { email, password: 'x' } })).status, 401);
      }
    }
    assert.ok(Date.now() - started < 1000, `took ${Date.now() - started} ms`);
    const longest = `${'a'.repeat(250)}@b.co`;
    assert.equal((await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email: longest } })).status, 201);
  });

  test('logging in correctly is never limited, for consumers and admins', async () => {
    for (let i = 0; i < 12; i++) {
      assert.equal((await app.request('POST', '/api/session', { body: { email: 'admin@example.com', password: SAMPLE.adminPassword } })).status, 200, `admin ${i}`);
    }
    for (let i = 0; i < 12; i++) await app.freeToken();
  });

  test('look-alike emails are refused before they reach the database', async () => {
    for (const email of ['ádmin@example.com', 'admin\u00ad@example.com', 'ad\u200bmin@example.com', 'admin@exámple.com', 'admin@example.com\u0001', 'ａdmin@example.com']) {
      assert.equal((await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email } })).status, 400, email);
      assert.equal((await app.request('POST', '/api/session', { body: { email, password: SAMPLE.adminPassword } })).status, 401, email);
    }
    assert.equal((await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email: "o'brien+films_1@mail-server.example.co.uk" } })).status, 201);
  });

  test('ten wrong passwords lock that account for a while, and no other', async () => {
    const attempt = (email, password, kind = 'consumers') => app.request('POST', '/api/session', { body: { email, password } });
    const email = 'locked@example.com';
    await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email } });
    for (let i = 0; i < 9; i++) assert.equal((await attempt(email, 'Wrong@123')).status, 401);
    assert.equal((await attempt(email, NEW_USER.password)).status, 200, 'the right password starts the count again');
    const burst = await Promise.all(Array.from({ length: 15 }, () => attempt(email, 'Wrong@123')));
    assert.deepEqual(burst.map((answer) => answer.status).sort(), [...Array(10).fill(401), ...Array(5).fill(429)]);
    assert.equal((await attempt('LOCKED@example.com', NEW_USER.password)).status, 429);
    const faked = await app.request('POST', '/api/session', { headers: { 'X-Forwarded-For': '203.0.113.7' }, body: { email, password: 'Wrong@123' } });
    assert.equal(faked.status, 429, 'a made-up address does not help without TRUSTED_PROXIES');
    assert.equal((await attempt('free@example.com', SAMPLE.consumerPassword)).status, 200);
  });

  test('a wrong password and an unknown email look the same', async () => {
    for (const kind of ['consumers', 'admin']) {
      const known = kind === 'admin' ? 'admin@example.com' : 'free@example.com';
      const wrong = await app.request('POST', '/api/session', { body: { email: known, password: 'Wrong@1234' } });
      const unknown = await app.request('POST', '/api/session', { body: { email: 'nobody@example.com', password: 'Wrong@1234' } });
      assert.equal(wrong.status, 401);
      assert.deepEqual(wrong, unknown);
      for (const body of [{}, { email: known }, { email: { a: 1 }, password: 'x' }, { email: known, password: { Password: 1 } }]) {
        assert.equal((await app.request('POST', '/api/session', { body })).status, 400, JSON.stringify(body));
      }
    }
  });

  test('an old SHA-256 admin password still works and is upgraded to bcrypt', async () => {
    const old = crypto.createHash('sha256').update('Old@Pass1').digest('hex');
    await app.db.query('INSERT INTO Admin (Admin_Name, Password, Email_ID) VALUES (?, ?, ?)', ['Old', old, 'old@example.com']);
    const wrong = await app.request('POST', '/api/session', { body: { email: 'old@example.com', password: 'nope' } });
    assert.equal(wrong.status, 401);
    await app.login('old@example.com', 'Old@Pass1', 'admin');
    const [[row]] = await app.db.query('SELECT Password FROM Admin WHERE Email_ID = ?', ['old@example.com']);
    assert.match(row.Password, /^\$2/);
    await app.login('old@example.com', 'Old@Pass1', 'admin');
  });

  test('a deleted admin cannot use an old token', async () => {
    await app.db.query('INSERT INTO Admin (Admin_Name, Password, Email_ID) VALUES (?, ?, ?)',
      ['Brief', crypto.createHash('sha256').update('Brief@Pass1').digest('hex'), 'brief@example.com']);
    const token = await app.login('brief@example.com', 'Brief@Pass1', 'admin');
    assert.equal((await app.request('GET', '/api/admin/movies', { token })).status, 200);
    await app.db.query('DELETE FROM Admin WHERE Email_ID = ?', ['brief@example.com']);
    assert.equal((await app.request('DELETE', '/api/admin/movies/1', { token })).status, 401);
    assert.equal(await count('Movies'), 34);
  });

  test('a token stops working when its account is deleted', async () => {
    const { body } = await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email: 'gone@example.com' } });
    await app.db.query('DELETE FROM Consumers WHERE Email_ID = ?', ['gone@example.com']);
    assert.equal((await app.request('GET', '/api/session', { token: body.token })).status, 401);
    assert.equal((await app.request('GET', '/api/movies/1', { token: body.token })).status, 401);
  });
});

describe('profile', () => {
  test('changing the password: consumer and admin', async () => {
    const { body } = await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email: 'change@example.com' } });
    await app.db.query('INSERT INTO Admin (Admin_Name, Password, Email_ID) VALUES (?, ?, ?)',
      ['Second', crypto.createHash('sha256').update(NEW_USER.password).digest('hex'), 'second@example.com']);
    const accounts = [['consumers', 'change@example.com', body.token],
      ['admin', 'second@example.com', await app.login('second@example.com', NEW_USER.password, 'admin')]];
    for (const [kind, email, token] of accounts) {
      const change = (currentPassword, newPassword) => app.request('PUT', '/api/session/password', { token, body: { currentPassword, newPassword } });
      assert.equal((await change('Wrong@123', 'Fresh@123')).status, 400);
      assert.equal((await change(NEW_USER.password, 'weak')).status, 400);
      assert.equal((await change(undefined, 'Fresh@123')).status, 400);
      await app.login(email, NEW_USER.password, kind); // nothing changed so far
      assert.equal((await change(NEW_USER.password, 'Fresh@123')).status, 200);
      await app.login(email, 'Fresh@123', kind);
      await assert.rejects(app.login(email, NEW_USER.password, kind), /401/);
    }
    await app.login('free@example.com'); // nobody else's password changed
    await app.adminToken();
  });

  test('the date of birth cannot be changed, because it decides the age limits', async () => {
    const token = await app.freeToken();
    assert.equal((await app.request('PUT', '/api/consumers/profile', { token, body: { dob: '1990-01-01' } })).status, 404);
    assert.equal((await app.request('GET', '/api/session', { token })).body.dob, '2000-01-15');
  });
});

describe('payments', () => {
  test('Premium needs create and then verify, once', async () => {
    const { body: { token } } = await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email: 'payer@example.com' } });
    const isPremium = async () => (await app.request('GET', '/api/payments/status', { token })).body.isPremium;

    assert.equal((await app.request('POST', '/api/payments/create', { token, body: { planType: 'gold' } })).status, 400);
    const payment = await app.request('POST', '/api/payments/create', { token, body: { planType: 'premium' } });
    assert.deepEqual([payment.status, payment.body.amount, payment.body.currency], [200, 649, 'INR']);
    assert.equal(await isPremium(), false);

    for (const paymentId of [undefined, 'made-up', '__proto__', 'constructor', { a: 1 }]) {
      assert.equal((await app.request('POST', '/api/payments/verify', { token, body: { paymentId } })).status, 400);
    }
    const other = await app.freeToken();
    const { paymentId } = payment.body;
    assert.equal((await app.request('POST', '/api/payments/verify', { token: other, body: { paymentId } })).status, 403);
    assert.equal(await isPremium(), false);

    const verified = await app.request('POST', '/api/payments/verify', { token, body: { paymentId } });
    assert.equal(verified.status, 200);
    assert.equal(await isPremium(), true);
    assert.equal((await app.request('GET', '/api/session', { token: verified.body.token })).body.isPremium, true);

    assert.equal((await app.request('POST', '/api/payments/verify', { token, body: { paymentId } })).status, 400);
    assert.equal((await app.request('POST', '/api/payments/create', { token, body: { planType: 'premium' } })).status, 409);
    const again = await app.login('payer@example.com', NEW_USER.password);
    assert.equal((await app.request('GET', '/api/session', { token: again })).body.isPremium, true);
  });

  test('there is no route that skips the payment', async () => {
    const token = await app.freeToken();
    assert.equal((await app.request('POST', '/api/payments/upgrade', { token })).status, 404);
  });
});

describe('movies', () => {
  test('the list has all 34 titles with their extras', async () => {
    const { status, body } = await app.request('GET', '/api/movies', { token: await app.freeToken() });
    assert.equal(status, 200);
    assert.equal(body.length, 34);
    const frozen = body.find((movie) => movie.Slug === 'frozen');
    assert.deepEqual([frozen.Movie_Name, frozen.isPremium, frozen.Poster_URL, frozen.Language], ['Frozen', false, 'posters/Disney1.png', 'English']);
  });

  test('free accounts are refused premium titles; premium and admin are not', async () => {
    const [free, premium, admin] = [await app.freeToken(), await app.premiumToken(), await app.adminToken()];
    for (const path of ['/api/movies/slug/inception', '/api/movies/3']) {
      const refused = await app.request('GET', path, { token: free });
      assert.deepEqual([refused.status, refused.body.code], [403, 'PREMIUM_REQUIRED']);
      assert.equal(refused.body.Details, undefined);
      assert.equal((await app.request('GET', path, { token: premium })).status, 200);
      assert.equal((await app.request('GET', path, { token: admin })).status, 200);
    }
    assert.equal((await app.request('GET', '/api/movies/slug/frozen', { token: free })).status, 200);
  });

  test('a movie page has cast, platforms and recommendations', async () => {
    const { body } = await app.request('GET', '/api/movies/slug/inception', { token: await app.premiumToken() });
    assert.equal(body.actors[0].Actor_Name, 'Leonardo DiCaprio');
    assert.ok(body.actors[0].character);
    assert.deepEqual(body.streaming.map((platform) => platform.name), ['Netflix', 'HBO Max']);
    assert.match(body.theaters[0].logo, /pvr/);
    assert.ok(body.recommendations.length > 0);
    assert.ok(body.trailerUrl);
  });

  test('the list and the actors route give free accounts nothing locked', async () => {
    const token = await app.freeToken();
    const { body } = await app.request('GET', '/api/movies', { token });
    for (const field of ['Details', 'OTTs', 'Booking_Platform']) assert.equal(field in body[0], false, field);
    assert.equal((await app.request('GET', '/api/actors/movie/3', { token })).status, 403);
    assert.equal((await app.request('GET', '/api/actors/movie/7abc', { token })).status, 404);
    assert.equal((await app.request('GET', '/api/actors/movie/7', { token })).status, 200);
  });

  test('unknown movies are 404, and "1abc" is not movie 1', async () => {
    const [premium, admin] = [await app.premiumToken(), await app.adminToken()];
    for (const path of ['/api/movies/999', '/api/movies/1abc', '/api/movies/slug/nope']) {
      assert.equal((await app.request('GET', path, { token: premium })).status, 404, path);
    }
    assert.equal((await app.request('DELETE', '/api/admin/movies/1abc', { token: admin })).status, 404);
    assert.equal((await app.request('GET', '/api/movies/1', { token: premium })).status, 200);
  });

  test('the actors route lists a movie\'s actors', async () => {
    const { body } = await app.request('GET', '/api/actors/movie/2', { token: await app.premiumToken() });
    assert.deepEqual(body.map((actor) => actor.Actor_Name), ['Pedro Pascal']);
  });
});

describe('age limits', () => {
  const childAccount = async (age, email) => {
    const today = new Date();
    const dob = `${today.getFullYear() - age}-01-01`;
    const { body } = await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email, dob } });
    const { body: { paymentId } } = await app.request('POST', '/api/payments/create', { token: body.token, body: { planType: 'premium' } });
    await app.request('POST', '/api/payments/verify', { token: body.token, body: { paymentId } });
    return body.token;
  };
  const open = async (token, slug) => (await app.request('GET', `/api/movies/slug/${slug}`, { token })).status;
  const listed = async (token) => (await app.request('GET', '/api/movies', { token })).body.map((movie) => movie.Slug);

  test('each age gets only what its certificates allow, even with Premium', async () => {
    const expected = {
      10: { frozen: 200, 'mobile-suit-gundame': 200, friends: 403, horimiya: 403, 'the-grudge': 403, berserk: 403 },
      13: { frozen: 200, friends: 200, horimiya: 403, 'the-grudge': 403, berserk: 403 },
      14: { horimiya: 200, mandalorian: 200, annabelle: 403, 'tokyo-ghoul': 403 },
      16: { 'the-grudge': 403, berserk: 403 },
      17: { 'the-grudge': 200, annabelle: 200, berserk: 200, 'tokyo-ghoul': 200 }
    };
    for (const [age, titles] of Object.entries(expected)) {
      const token = await childAccount(Number(age), `age${age}@example.com`);
      const list = await listed(token);
      for (const [slug, status] of Object.entries(titles)) {
        assert.equal(await open(token, slug), status, `${slug} at ${age}`);
        assert.equal(list.includes(slug), status === 200, `${slug} in the list at ${age}`);
      }
    }
    // Its recommendations are other anime, most of them not for children
    const recommended = async (token) => (await app.request('GET', '/api/movies/slug/mobile-suit-gundame', { token })).body.recommendations.map((other) => other.Slug);
    const child = await app.login('age10@example.com', NEW_USER.password);
    const allowed = await listed(child);
    const all = await recommended(await app.adminToken());
    assert.ok(all.some((slug) => !allowed.includes(slug)));
    assert.deepEqual(await recommended(child), all.filter((slug) => allowed.includes(slug)));
  });

  test('the refusal names the age, gives nothing away, and covers the actors route', async () => {
    const token = await childAccount(9, 'nine@example.com');
    const { status, body } = await app.request('GET', '/api/movies/slug/the-grudge', { token });
    assert.deepEqual([status, body], [403, { error: 'This movie is for ages 17 and over', code: 'AGE_LIMIT' }]);
    assert.equal((await app.request('GET', '/api/actors/movie/24', { token })).status, 403);
  });

  test('an account without a birth date counts as a child', async () => {
    const { body } = await app.request('POST', '/api/consumers/register', { body: { ...NEW_USER, email: 'nodob@example.com' } });
    await app.db.query('UPDATE Consumers SET DOB = NULL WHERE Email_ID = ?', ['nodob@example.com']);
    assert.equal(await open(body.token, 'the-grudge'), 403);
    assert.equal(await open(body.token, 'frozen'), 200);
  });

  test('an admin can choose the age, and children then see the movie', async () => {
    const admin = await app.adminToken();
    const child = await app.login('age10@example.com', NEW_USER.password);
    const save = (method, path, Min_Age) => app.request(method, path, { token: admin, body: { ...MOVIE, genre: 'Disney', Min_Age } });
    const { body } = await save('POST', '/api/admin/movies', 0);
    assert.equal(await open(child, body.Slug), 200);
    assert.ok((await listed(child)).includes(body.Slug));

    const path = `/api/admin/movies/${body.Movie_ID}`;
    await save('PUT', path, 13);
    assert.equal(await open(child, body.Slug), 403);
    assert.equal((await app.request('GET', path, { token: admin })).body.minimumAge, 13);
    await save('PUT', path, undefined);
    assert.equal((await app.request('GET', path, { token: admin })).body.minimumAge, 17);
    for (const wrong of [-1, 5, 18, '0', true, [0], 13.5]) {
      assert.equal((await save('PUT', path, wrong)).status, 400, JSON.stringify(wrong));
      assert.equal((await save('POST', '/api/admin/movies', wrong)).status, 400, JSON.stringify(wrong));
    }
    await app.request('DELETE', path, { token: admin });

    // The choice also counts for a built-in title, whose certificate is then not shown
    const { body: grudge } = await app.request('GET', '/api/movies/slug/the-grudge', { token: admin });
    assert.deepEqual([grudge.minimumAge, grudge.certificate], [17, 'R']);
    await app.db.query('UPDATE Movies SET Min_Age = 14 WHERE Slug = ?', ['the-grudge']);
    const { body: changed } = await app.request('GET', '/api/movies/slug/the-grudge', { token: admin });
    await app.db.query('UPDATE Movies SET Min_Age = NULL WHERE Slug = ?', ['the-grudge']);
    assert.deepEqual([changed.minimumAge, changed.certificate], [14, null]);
  });

  test('a movie an admin adds has no certificate, so it is for 17 and over', async () => {
    const admin = await app.adminToken();
    const { body } = await app.request('POST', '/api/admin/movies', { token: admin, body: { ...MOVIE, genre: 'Disney' } });
    assert.equal(await open(await app.login('age16@example.com', NEW_USER.password), body.Slug), 403);
    assert.equal(await open(await app.login('age17@example.com', NEW_USER.password), body.Slug), 200);
    await app.request('DELETE', `/api/admin/movies/${body.Movie_ID}`, { token: admin });
  });
});

describe('admin movies', () => {
  test('a new movie never gets the Slug or the details of a deleted one', async () => {
    const token = await app.adminToken();
    const add = async (Movie_Name) => (await app.request('POST', '/api/admin/movies', { token, body: { ...MOVIE, Movie_Name } })).body;
    const first = await add('Same Name');
    await app.request('DELETE', `/api/admin/movies/${first.Movie_ID}`, { token });
    const second = await add('Same Name');
    assert.notEqual(second.Slug, first.Slug);

    // A built-in title, even while it still exists
    const { Slug, Movie_ID } = await add('Rings');
    const { body } = await app.request('GET', `/api/movies/slug/${Slug}`, { token });
    assert.notEqual(Slug, 'rings');
    assert.deepEqual([body.isBuiltIn, body.trailerUrl, body.synopsis, body.reviews], [false, null, null, []]);
    for (const id of [second.Movie_ID, Movie_ID]) await app.request('DELETE', `/api/admin/movies/${id}`, { token });
  });

  test('a built-in title that gets another name loses its old details; a spelling fix does not', async () => {
    const token = await app.adminToken();
    const { body: rings } = await app.request('GET', '/api/movies/slug/rings', { token });
    const rename = async (Movie_Name) => {
      const { status } = await app.request('PUT', `/api/admin/movies/${rings.Movie_ID}`, { token, body: {
        Movie_Name, genre: rings.Genre, isPremium: rings.isPremium, OTTs: rings.OTTs, Booking_Platform: rings.Booking_Platform,
        Details: rings.Details, Poster_URL: rings.Poster_URL, actors: rings.actors.map((actor) => actor.Actor_Name)
      } });
      assert.equal(status, 200);
      return (await app.request('GET', '/api/movies/slug/rings', { token })).body;
    };
    assert.equal((await rename(' RINGS! ')).trailerUrl, rings.trailerUrl);
    const other = await rename('Something Else');
    assert.deepEqual([other.isBuiltIn, other.trailerUrl, other.synopsis, other.director, other.certificate, other.Rating, other.reviews, other.recommendations],
      [false, null, null, null, null, null, [], []]);
    const back = await rename('Rings');
    assert.deepEqual([back.trailerUrl, back.reviews], [rings.trailerUrl, rings.reviews]);
  });

  test('add, edit and delete', async () => {
    const token = await app.adminToken();
    const added = await app.request('POST', '/api/admin/movies', { token, body: MOVIE });
    assert.equal(added.status, 201);
    assert.match(added.body.Slug, /^laapataa-ladies-[0-9a-f]{8}$/);
    const page = async () => (await app.request('GET', `/api/movies/slug/${added.body.Slug}`, { token })).body;
    assert.deepEqual((await page()).actors.map((actor) => actor.Actor_Name).sort(), ['Nitanshi Goel', 'Tom Hanks']);
    assert.equal((await app.db.query("SELECT COUNT(*) AS n FROM Actors WHERE Actor_Name = 'Tom Hanks'"))[0][0].n, 1);

    const twin = await app.request('POST', '/api/admin/movies', { token, body: MOVIE });
    assert.notEqual(twin.body.Slug, added.body.Slug);

    const id = added.body.Movie_ID;
    const edited = await app.request('PUT', `/api/admin/movies/${id}`, { token, body: { ...MOVIE, Movie_Name: 'Lost Ladies', isPremium: true, actors: ['Sparsh Shrivastava'] } });
    assert.equal(edited.status, 200);
    const after = await page();
    assert.deepEqual([after.Movie_Name, after.isPremium, after.actors.map((actor) => actor.Actor_Name)], ['Lost Ladies', true, ['Sparsh Shrivastava']]);

    for (const movieId of [id, twin.body.Movie_ID]) {
      assert.equal((await app.request('DELETE', `/api/admin/movies/${movieId}`, { token })).status, 200);
    }
    assert.equal((await app.request('DELETE', `/api/admin/movies/${id}`, { token })).status, 404);
    assert.equal((await app.db.query('SELECT COUNT(*) AS n FROM Acts_in WHERE Movie_ID = ?', [id]))[0][0].n, 0);
    assert.equal((await app.request('GET', '/api/admin/movies', { token })).body.length, 34);
  });

  test('refuses movies that cannot be saved', async () => {
    const token = await app.adminToken();
    for (const change of [
      { Movie_Name: '' }, { Movie_Name: '   ' }, { Movie_Name: 'x'.repeat(256) }, { Movie_Name: { a: 1 } },
      { genre: undefined }, { genre: 'x'.repeat(51) }, { genre: ',,' }, { genre: 'Action,Adventure,Animation,Comedy,Family,Fantasy' }, { Details: undefined }, { isPremium: 'false' },
      { actors: 'Tom Hanks' }, { actors: [{}] },
      { Poster_URL: 'javascript:alert(1)' }, { Poster_URL: 'https://x.com/"onerror="alert(1)' }
    ]) {
      for (const [method, path] of [['POST', '/api/admin/movies'], ['PUT', '/api/admin/movies/1']]) {
        const { status, body } = await app.request(method, path, { token, body: { ...MOVIE, ...change } });
        assert.equal(status, 400, `${method} ${JSON.stringify(change)}`);
        assert.ok(body.error);
      }
    }
    assert.equal((await app.request('POST', '/api/admin/movies', { token })).status, 400);
    assert.equal((await app.request('PUT', '/api/admin/movies/999', { token, body: MOVIE })).status, 404);
    assert.equal(await count('Movies'), 34);
  });

  test('movie saves take turns, so MySQL cannot store a new actor twice', async () => {
    const token = await app.adminToken();
    const original = app.db.getConnection;
    let asked = 0;
    let most = 0;
    app.db.getConnection = async () => {
      asked += 1;
      most = Math.max(most, asked);
      await new Promise((resolve) => { setTimeout(resolve, 30); }); // time for the other requests to arrive
      const connection = await original();
      return { ...connection, release: () => { asked -= 1; connection.release(); } };
    };
    try {
      const answers = await Promise.all(Array.from({ length: 5 }, () => app.request('POST', '/api/admin/movies', { token, body: { ...MOVIE, actors: ['Same New Actor'] } })));
      assert.deepEqual(answers.map((answer) => answer.status), Array(5).fill(201));
      for (const { body } of answers) await app.request('DELETE', `/api/admin/movies/${body.Movie_ID}`, { token });
    } finally {
      app.db.getConnection = original;
    }
    assert.equal(most, 1, 'two saves were open at the same time');
    assert.equal((await app.db.query("SELECT COUNT(*) AS n FROM Actors WHERE Actor_Name = 'Same New Actor'"))[0][0].n, 1);
  });

  test('a connection that breaks: the real error is logged, and the next save works', async () => {
    const token = await app.adminToken();
    const original = app.db.getConnection;
    const originalLog = console.error;
    const logged = [];
    app.db.getConnection = async () => {
      const connection = await original();
      return {
        ...connection,
        query: async (sql, params) => {
          if (/INSERT INTO Acts_in/.test(sql)) throw new Error('Connection lost');
          return connection.query(sql, params);
        },
        rollback: async () => { await connection.rollback(); throw new Error('closed state'); }
      };
    };
    console.error = (err) => logged.push(err.message);
    try {
      const { status, body } = await app.request('POST', '/api/admin/movies', { token, body: MOVIE });
      assert.deepEqual([status, body.error], [500, 'Database error during insert']);
    } finally {
      app.db.getConnection = original;
      console.error = originalLog;
    }
    assert.deepEqual(logged, ['Connection lost']);
    const added = await app.request('POST', '/api/admin/movies', { token, body: MOVIE });
    assert.equal(added.status, 201);
    await app.request('DELETE', `/api/admin/movies/${added.body.Movie_ID}`, { token });
  });

  test('a failure halfway leaves nothing behind', async () => {
    const token = await app.adminToken();
    const original = app.db.getConnection;
    app.db.getConnection = async () => {
      const connection = await original();
      return {
        ...connection,
        query: (sql, params) => (/INSERT INTO Acts_in/.test(sql)
          ? Promise.reject(new Error('the connection dropped'))
          : connection.query(sql, params))
      };
    };
    const before = [await count('Movies'), await count('Actors'), await count('Acts_in')];
    try {
      await quietly(async () => {
        assert.equal((await app.request('POST', '/api/admin/movies', { token, body: { ...MOVIE, actors: ['Brand New'] } })).status, 500);
        assert.equal((await app.request('PUT', '/api/admin/movies/1', { token, body: MOVIE })).status, 500);
      });
    } finally {
      app.db.getConnection = original;
    }
    assert.deepEqual([await count('Movies'), await count('Actors'), await count('Acts_in')], before);
    assert.equal((await app.request('GET', '/api/movies/1', { token })).body.Movie_Name, 'Avengers Endgame');
  });
});
