// backend/accounts.js
// Reading accounts from the database, in the shape the pages use.
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const db = require('./db');
const { ageOn } = require('./validate');

function consumerView(row) {
  return {
    role: 'consumer',
    consumerId: row.Consumer_ID,
    email: row.Email_ID,
    isPremium: !!row.isPremium,
    dob: row.DOB,
    age: ageOn(row.DOB)
  };
}

function adminView(row) {
  return { role: 'admin', adminId: row.Admin_ID, name: row.Admin_Name, email: row.Email_ID };
}

async function findConsumer(consumerId) {
  const [rows] = await db.query('SELECT * FROM Consumers WHERE Consumer_ID = ?', [consumerId]);
  return rows[0] || null;
}

async function findAdmin(adminId) {
  const [rows] = await db.query('SELECT * FROM Admin WHERE Admin_ID = ?', [adminId]);
  return rows[0] || null;
}

// Who a login token belongs to, read fresh, so a deleted account or a changed
// plan counts straight away. Null if the account is gone.
async function currentAccount(user) {
  if (user.role === 'admin') {
    const admin = await findAdmin(user.adminId);
    return admin && adminView(admin);
  }
  const consumer = await findConsumer(user.consumerId);
  return consumer && consumerView(consumer);
}

// Admin passwords use bcrypt, like consumers. Older rows hold an SHA-256 hash:
// those still work, and are replaced with bcrypt at the next login.
async function checkPassword(password, stored) {
  if (/^[0-9a-f]{64}$/i.test(stored)) {
    const hashedInput = crypto.createHash('sha256').update(password).digest();
    return crypto.timingSafeEqual(hashedInput, Buffer.from(stored, 'hex'));
  }
  return bcrypt.compare(password, stored);
}

module.exports = { checkPassword, consumerView, adminView, findConsumer, findAdmin, currentAccount };
