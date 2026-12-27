// seedAccounts.js
// Creates the first admin and two sample consumers. The passwords come from the
// environment, so they are never written in the code:
//   ADMIN_PASSWORD     for admin@example.com
//   CONSUMER_PASSWORD  for free@example.com and premium@example.com
// Safe to run twice: accounts that exist are left as they are.

const bcrypt = require('bcrypt');
const { withConnection, runScript } = require('./script');
const { passwordError } = require('./validate');

const ADMIN = { name: 'Admin', email: 'admin@example.com' };
const CONSUMERS = [
  { email: 'free@example.com', dob: '2000-01-15', isPremium: 0 },
  { email: 'premium@example.com', dob: '1998-06-30', isPremium: 1 }
];

async function seedAccounts(connection, { adminPassword, consumerPassword }) {
  for (const [name, password] of [['ADMIN_PASSWORD', adminPassword], ['CONSUMER_PASSWORD', consumerPassword]]) {
    if (!password) throw new Error(`${name} is not set.`);
    if (passwordError(password)) throw new Error(`${name}: ${passwordError(password)}.`);
  }

  const add = async (table, email, sql, values) => {
    const [existing] = await connection.query(`SELECT Email_ID FROM ${table} WHERE Email_ID = ?`, [email]);
    if (existing.length === 0) await connection.query(sql, values);
    console.log(`${email}: ${existing.length === 0 ? 'created' : 'already exists, not changed'}`);
  };

  await add('Admin', ADMIN.email,
    'INSERT INTO Admin (Admin_Name, Password, Email_ID) VALUES (?, ?, ?)',
    [ADMIN.name, await bcrypt.hash(adminPassword, 10), ADMIN.email]);

  for (const { email, dob, isPremium } of CONSUMERS) {
    await add('Consumers', email,
      'INSERT INTO Consumers (Email_ID, Password, DOB, isPremium) VALUES (?, ?, ?, ?)',
      [email, await bcrypt.hash(consumerPassword, 10), dob, isPremium]);
  }
}

if (require.main === module) {
  runScript(() => withConnection((connection) => seedAccounts(connection, {
    adminPassword: process.env.ADMIN_PASSWORD,
    consumerPassword: process.env.CONSUMER_PASSWORD
  })));
}

module.exports = { seedAccounts, ADMIN, CONSUMERS };
