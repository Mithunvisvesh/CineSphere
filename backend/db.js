const mysql = require('mysql2');
const { dbSettings } = require('./config');

const pool = mysql.createPool({
  ...dbSettings(),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = pool.promise();
