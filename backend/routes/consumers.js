// backend/routes/consumers.js
const express = require('express');
const router = express.Router();
const db = require('../db');
const bcrypt = require('bcrypt');
const { authMiddleware, signToken } = require('../middleware/auth');
const { consumerView, findConsumer } = require('../accounts');
const { cleanEmail, emailError, passwordError, dobError } = require('../validate');

const tokenFor = (consumerId) => signToken({ consumerId, role: 'consumer' });

// --- Registration ---
// Everyone starts on the free plan; Premium comes only from /api/payments.
router.post('/register', async (req, res) => {
  const { email, password, dob } = req.body || {};

  const problem = emailError(email) || passwordError(password) || dobError(dob);
  if (problem) return res.status(400).json({ error: problem });

  try {
    // An admin's email would make it unclear which account is logging in.
    const [admins] = await db.query('SELECT Admin_ID FROM Admin WHERE Email_ID = ?', [cleanEmail(email)]);
    if (admins.length > 0) return res.status(400).json({ error: 'Email already registered' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO Consumers (Email_ID, Password, DOB, isPremium) VALUES (?, ?, ?, ?)',
      [cleanEmail(email), hashedPassword, dob, 0]
    );

    res.status(201).json({
      message: 'Consumer registered as freemium',
      token: tokenFor(result.insertId),
      account: consumerView(await findConsumer(result.insertId))
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Email already registered' });
    }
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// --- Protected profile route ---
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const consumer = await findConsumer(req.user.consumerId);
    if (!consumer) return res.status(404).json({ error: 'Consumer not found' });
    res.json(consumerView(consumer));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

module.exports = router;
