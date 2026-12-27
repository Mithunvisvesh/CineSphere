const { test, describe, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
require('./helpers');
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');
const { createStandIn } = require('../standin/db');
const { fillSampleData, SAMPLE } = require('../standin/sample');
const { seedAccounts } = require('../seedAccounts');
const { populateData } = require('../populateData');
const { setup } = require('../setupDB');
const { dbSettings } = require('../config');
const { ageOn } = require('../validate');
const { movies } = require('../data/movies.json');

const noConnection = mysql.createConnection;
const quiet = { ...console };
async function quietly(work) {
  console.log = () => {};
  try { return await work(); } finally { console.log = quiet.log; }
}

afterEach(() => {
  mysql.createConnection = noConnection;
  delete process.env.DB_NAME;
  delete process.env.DB_PASSWORD;
});

describe('settings', () => {
  test('a missing password stops everything, before connecting', async () => {
    assert.throws(dbSettings, /DB_PASSWORD is not set/);
    await assert.rejects(setup(), /DB_PASSWORD is not set/);
  });

  test('DB_NAME is followed and cannot carry SQL', () => {
    process.env.DB_PASSWORD = 'x';
    assert.equal(dbSettings().database, 'cinesphere_db');
    process.env.DB_NAME = 'cinesphere_dev';
    assert.equal(dbSettings().database, 'cinesphere_dev');
    assert.deepEqual(dbSettings().dateStrings, ['DATE'], 'birthdays must arrive as text');
    process.env.DB_NAME = 'a`; DROP DATABASE b';
    assert.throws(dbSettings, /DB_NAME/);
  });
});

describe('setupDB', () => {
  // Records the SQL instead of running it
  function fakeServer(columns) {
    const sent = [];
    mysql.createConnection = async (settings) => {
      assert.equal(settings.database, undefined);
      return {
        query: async (sql) => {
          sent.push(sql);
          return /information_schema/.test(sql) ? [columns.map((name) => ({ name }))] : [{}];
        },
        end: async () => {}
      };
    };
    process.env.DB_PASSWORD = 'x';
    process.env.DB_NAME = 'cinesphere_dev';
    return sent;
  }

  test('creates only the database named in DB_NAME', async () => {
    const sent = fakeServer([]);
    await quietly(setup);
    assert.ok(sent.includes('CREATE DATABASE IF NOT EXISTS `cinesphere_dev`;'));
    assert.ok(sent.includes('USE `cinesphere_dev`;'));
    assert.doesNotMatch(sent.join('\n'), /cinesphere_db|DROP|ALTER/);
  });

  test('adds the age column to a database that lacks it, once', async () => {
    const alters = (sent) => sent.filter((sql) => /ALTER/.test(sql));
    const sent = fakeServer(['Movie_ID', 'Slug', 'Movie_Name']);
    await quietly(setup);
    assert.deepEqual(alters(sent), ['ALTER TABLE Movies ADD COLUMN Min_Age TINYINT']);
    assert.ok(sent.indexOf('USE `cinesphere_dev`;') < sent.indexOf(alters(sent)[0]));
    const again = fakeServer(['Movie_ID', 'Slug', 'Movie_Name', 'Min_Age']);
    await quietly(setup);
    assert.deepEqual(alters(again), []);
  });

  test('leaves a database from an older version alone', async () => {
    const sent = fakeServer(['Movie_ID', 'Movie_Name']);
    await assert.rejects(quietly(setup), /older version/);
    assert.equal(sent.length, 1);
  });
});

describe('seedAccounts and populateData', () => {
  test('running twice changes nothing', async () => {
    const db = createStandIn();
    await fillSampleData(db);
    const [before] = await db.query('SELECT * FROM Consumers');
    await quietly(() => seedAccounts(db, { adminPassword: 'Other@123', consumerPassword: 'Other@123' }));
    assert.deepEqual((await db.query('SELECT * FROM Consumers'))[0], before);
    assert.equal(before.length, 2);
    assert.ok(await bcrypt.compare(SAMPLE.consumerPassword, before[0].Password));

    const connection = await db.getConnection();
    await assert.rejects(populateData(connection), /already has data/);
    connection.release();
    assert.equal((await db.query('SELECT COUNT(*) AS n FROM Movies'))[0][0].n, 34);
  });

  test('missing or weak passwords add nobody', async () => {
    const db = createStandIn();
    await assert.rejects(seedAccounts(db, { adminPassword: 'Good@1234' }), /CONSUMER_PASSWORD is not set/);
    await assert.rejects(seedAccounts(db, { adminPassword: 'weak', consumerPassword: 'Good@1234' }), /ADMIN_PASSWORD/);
    assert.equal((await db.query('SELECT COUNT(*) AS n FROM Admin'))[0][0].n, 0);
  });

  test('populateData needs the accounts, and adds all or nothing', async () => {
    const db = createStandIn();
    const connection = await db.getConnection();
    await assert.rejects(populateData(connection), /seedAccounts/);

    await quietly(() => seedAccounts(db, SAMPLE));
    // Movie numbers no longer start at 1
    await db.query("INSERT INTO Movies (Slug, Movie_Name) VALUES ('x', 'x')");
    await db.query('DELETE FROM Movies');
    await assert.rejects(populateData(connection), /newly created database/);
    for (const table of ['Movies', 'Actors', 'Acts_in']) {
      assert.equal((await db.query(`SELECT COUNT(*) AS n FROM ${table}`))[0][0].n, 0, table);
    }
  });

  test('every movie matches movies.json: slug, title, premium flag, poster and cast', async () => {
    const db = createStandIn();
    await fillSampleData(db);
    const [rows] = await db.query('SELECT * FROM Movies ORDER BY Movie_ID');
    assert.equal(rows.length, movies.length);
    for (const [index, movie] of movies.entries()) {
      const row = rows[index];
      assert.deepEqual([row.Slug, row.Movie_Name, !!row.isPremium], [movie.id, movie.title, movie.isPremium]);
      assert.ok(fs.existsSync(path.join(__dirname, '../../homepage', row.Poster_URL)), row.Poster_URL);
      const [actors] = await db.query('SELECT Actor_Name FROM Actors JOIN Acts_in USING (Actor_ID) WHERE Movie_ID = ?', [row.Movie_ID]);
      assert.deepEqual(actors.map((actor) => actor.Actor_Name).sort(), movie.cast.map((person) => person.name).sort(), movie.title);
    }
  });
});

test('starting without JWT_SECRET fails with a clear message', () => {
  // JWT_SECRET is set but empty, so .env cannot supply it, and dotenv is replaced as well
  const code = `require('./test/helpers'); require('./standin/db').installStandIn();
    process.env.JWT_SECRET = ''; process.argv[1] = require.resolve('./index');
    require('node:module').runMain();`;
  assert.throws(
    () => execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', code], { cwd: path.join(__dirname, '..'), stdio: 'pipe' }),
    (err) => err.status === 1 && /JWT_SECRET is not set/.test(err.stderr.toString())
  );
});

test('no password is written in the back end', () => {
  const folder = path.join(__dirname, '..');
  const files = fs.readdirSync(folder, { recursive: true })
    .filter((file) => file.endsWith('.js') && !/^(node_modules|test|standin)\b/.test(file));
  assert.ok(files.length > 10);
  for (const file of files) {
    assert.doesNotMatch(fs.readFileSync(path.join(folder, file), 'utf8'), /password['"]?\s*[:=]\s*['"]|(PASSWORD|SECRET)\s*\|\|/i, file);
  }
});

test('age counts whole birthdays', () => {
  const today = new Date(2026, 11, 25);
  assert.equal(ageOn('2013-12-25', today), 13);
  assert.equal(ageOn('2013-12-26', today), 12);
  assert.equal(ageOn('2004-02-29', new Date(2026, 1, 28)), 21);
  assert.equal(ageOn('2004-02-29', new Date(2026, 2, 1)), 22);
  assert.equal(ageOn('2004-02-30', today), null);
  assert.equal(ageOn(null, today), null);
});
