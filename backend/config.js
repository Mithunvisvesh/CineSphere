// backend/config.js
// Settings for the app and the database scripts. The MySQL password has no
// default: it must be in backend/.env (or the environment).
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

function dbSettings() {
  const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (DB_PASSWORD === undefined) {
    throw new Error('DB_PASSWORD is not set. Add it to backend/.env (see README.md).');
  }
  const database = DB_NAME || 'cinesphere_db';
  if (!/^\w+$/.test(database)) {
    throw new Error('DB_NAME may only contain letters, numbers and underscores.');
  }
  return {
    host: DB_HOST || 'localhost',
    user: DB_USER || 'root',
    password: DB_PASSWORD,
    database,
    dateStrings: ['DATE'] // keep a birthday as 'YYYY-MM-DD', whatever the time zone
  };
}

module.exports = { dbSettings };
