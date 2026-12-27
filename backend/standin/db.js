// backend/standin/db.js
// An in-memory database that answers like the mysql2 pool in ../db.js, so tests
// and `npm run demo` never contact MySQL. It uses the SQLite built into Node
// (22.13 or newer), so the app's own SQL really runs.
const { DatabaseSync } = require('node:sqlite');
const schema = require('../schema');

// The few MySQL spellings SQLite does not accept. VARCHAR keeps its length limit
// and ignores upper/lower case, as MySQL does by default.
function toSqlite(sql) {
  return sql
    .replace(/INT AUTO_INCREMENT PRIMARY KEY/g, 'INTEGER PRIMARY KEY AUTOINCREMENT')
    .replace(/(\w+) VARCHAR\((\d+)\)/g, '$1 TEXT COLLATE NOCASE CHECK(length($1) <= $2)');
}

function toMysqlError(err) {
  if (/UNIQUE constraint failed/.test(err.message)) err.code = 'ER_DUP_ENTRY';
  else if (/FOREIGN KEY constraint failed/.test(err.message)) err.code = 'ER_NO_REFERENCED_ROW_2';
  else if (/CHECK constraint failed/.test(err.message)) err.code = 'ER_DATA_TOO_LONG';
  return err;
}

function createStandIn() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(toSqlite(schema));

  async function query(sql, params = []) {
    const values = params.map((value) => {
      if (value === undefined) return null;
      if (typeof value === 'boolean') return value ? 1 : 0;
      if (value !== null && typeof value === 'object') {
        throw new Error('The stand-in only accepts plain values as SQL parameters');
      }
      return value;
    });
    try {
      const statement = sqlite.prepare(sql);
      if (/^\s*SELECT/i.test(sql)) return [statement.all(...values).map((row) => ({ ...row }))];
      const result = statement.run(...values);
      return [{ insertId: Number(result.lastInsertRowid), affectedRows: Number(result.changes) }];
    } catch (err) {
      throw toMysqlError(err);
    }
  }

  // One in-memory database has one connection, so transactions take turns.
  let lastTurn = Promise.resolve();
  async function getConnection() {
    const previous = lastTurn;
    let endTurn;
    lastTurn = new Promise((resolve) => { endTurn = resolve; });
    await previous;
    return {
      query,
      beginTransaction: async () => sqlite.exec('BEGIN'),
      commit: async () => sqlite.exec('COMMIT'),
      rollback: async () => { try { sqlite.exec('ROLLBACK'); } catch { /* nothing open */ } },
      release: () => endTurn()
    };
  }

  return { query, getConnection, end: async () => sqlite.close() };
}

// Make require('../db') return the stand-in. Call this before loading the app:
// the real db.js (and with it .env) is then never loaded.
function installStandIn() {
  const standIn = createStandIn();
  const file = require.resolve('../db');
  require.cache[file] = { id: file, filename: file, loaded: true, exports: standIn };
  return standIn;
}

module.exports = { createStandIn, installStandIn };
