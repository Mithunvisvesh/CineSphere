// backend/routes/session.js
const express = require('express');
const router = express.Router();
const { requireLogin, signToken } = require('../middleware/auth');
const bcrypt = require('bcrypt');
const db = require('../db');
const { currentAccount, findAdmin, findConsumer, checkPassword, consumerView, adminView } = require('../accounts');
const { mayTry, forget } = require('../loginLimit');
const { passwordError, cleanEmail, emailError } = require('../validate');

// GET who is logged in. Every signed-in page asks this first.
router.get('/', requireLogin, async (req, res) => {
  const account = await currentAccount(req.user);
  if (!account) return res.status(401).json({ error: 'This account no longer exists' });
  res.json(account);
});

// POST log in, for consumers and admins alike
// Body: { email, password }
router.post('/', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const refuse = () => res.status(401).json({ error: 'Email or password is incorrect' });
  if (emailError(email)) return refuse();

  const attempt = `login ${cleanEmail(email)}`;
  if (!mayTry(req, res, attempt)) return;

  const [[consumer]] = await db.query('SELECT * FROM Consumers WHERE Email_ID = ?', [cleanEmail(email)]);
  if (consumer && await checkPassword(password, consumer.Password)) {
    forget(req, attempt);
    return res.json({ token: signToken({ consumerId: consumer.Consumer_ID, role: 'consumer' }), account: consumerView(consumer) });
  }

  const [[admin]] = await db.query('SELECT * FROM Admin WHERE Email_ID = ?', [cleanEmail(email)]);
  if (admin && await checkPassword(password, admin.Password)) {
    forget(req, attempt);
    if (!admin.Password.startsWith('$2')) {
      await db.query('UPDATE Admin SET Password = ? WHERE Admin_ID = ?', [await bcrypt.hash(password, 10), admin.Admin_ID]);
    }
    return res.json({ token: signToken({ adminId: admin.Admin_ID, role: 'admin' }), account: adminView(admin) });
  }
  refuse();
});

// PUT a new password for whoever is logged in
// Body: { currentPassword, newPassword }
router.put('/password', requireLogin, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const isAdmin = req.user.role === 'admin';

  if (typeof currentPassword !== 'string' || !currentPassword) {
    return res.status(400).json({ error: 'Enter your current password' });
  }
  const problem = passwordError(newPassword);
  if (problem) return res.status(400).json({ error: problem });

  const row = isAdmin ? await findAdmin(req.user.adminId) : await findConsumer(req.user.consumerId);
  if (!row) return res.status(401).json({ error: 'This account no longer exists' });
  const attempt = `password ${req.user.role} ${row.Admin_ID || row.Consumer_ID}`;
  if (!mayTry(req, res, attempt)) return;
  // Not 401: the login itself is fine, so the page must not log the user out
  if (!(await checkPassword(currentPassword, row.Password))) {
    return res.status(400).json({ error: 'Current password is incorrect' });
  }

  forget(req, attempt);

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  if (isAdmin) await db.query('UPDATE Admin SET Password = ? WHERE Admin_ID = ?', [hashedPassword, row.Admin_ID]);
  else await db.query('UPDATE Consumers SET Password = ? WHERE Consumer_ID = ?', [hashedPassword, row.Consumer_ID]);
  res.json({ message: 'Password changed' });
});

module.exports = router;
