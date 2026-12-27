// setupDB.js
// Creates the database named in DB_NAME (cinesphere_db if not set) and its tables.
// Existing tables and data are left alone.

const mysql = require('mysql2/promise');
const { runScript } = require('./script');
const createTablesSQL = require('./schema');

async function setup() {
    const { database, ...server } = require('./config').dbSettings();
    const connection = await mysql.createConnection({ ...server, multipleStatements: true });

    try {
        // A Movies table without Slug comes from an older version of the project
        const [columns] = await connection.query(
            `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Movies'`,
            [database]
        );
        if (columns.length > 0 && !columns.some((column) => column.name === 'Slug')) {
            throw new Error(`${database} was made by an older version and has not been changed. Set DB_NAME to a new name and run this again.`);
        }

        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\`;`);
        await connection.query(`USE \`${database}\`;`);
        console.log(`Database ${database} created or already exists.`);

        await connection.query(createTablesSQL);
        // A database made before admins could choose an age
        if (columns.length > 0 && !columns.some((column) => column.name === 'Min_Age')) {
            await connection.query('ALTER TABLE Movies ADD COLUMN Min_Age TINYINT');
            console.log('Added the column Min_Age to Movies.');
        }
        console.log('Tables created successfully.');
        console.log('Setup complete. Next: node seedAccounts.js');
    } finally {
        await connection.end();
    }
}

if (require.main === module) runScript(setup);

module.exports = { setup };
