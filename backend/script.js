// backend/script.js
// Shared by the database scripts: connect, and report failure to the caller.
const mysql = require('mysql2/promise');

// Runs work(connection) on the database named in DB_NAME.
async function withConnection(work) {
  const settings = require('./config').dbSettings(); // read .env only when really connecting
  const connection = await mysql.createConnection(settings);
  try {
    const [[{ name }]] = await connection.query('SELECT DATABASE() AS name');
    console.log(`Database: ${name}`);
    await work(connection);
  } finally {
    await connection.end();
  }
}

// Runs a script and makes it exit with an error code if it fails.
function runScript(main) {
  main().catch((err) => {
    console.error(`Failed: ${err.message || err.code}`);
    process.exitCode = 1;
  });
}

module.exports = { withConnection, runScript };
