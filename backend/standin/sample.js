// backend/standin/sample.js
// The sample accounts and movies, for the stand-in database only. These
// passwords are public: never use them for a real database.
const { seedAccounts } = require('../seedAccounts');
const { populateData } = require('../populateData');

const SAMPLE = { adminPassword: 'Admin@Demo1', consumerPassword: 'Movie@Demo1' };

async function fillSampleData(standIn) {
  const connection = await standIn.getConnection();
  const log = console.log;
  console.log = () => {};
  try {
    await seedAccounts(connection, SAMPLE);
    await populateData(connection);
  } finally {
    console.log = log;
    connection.release();
  }
}

module.exports = { fillSampleData, SAMPLE };
