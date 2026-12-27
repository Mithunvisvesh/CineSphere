// backend/routes/payments.js
// A simulated payment: no money is taken. /create opens a payment and /verify
// completes it, which is the only way an account becomes Premium.
const express = require('express');
const router = express.Router();
const db = require('../db');
const { authMiddleware, signToken } = require('../middleware/auth');
const { findConsumer } = require('../accounts');
const crypto = require('crypto');
const { paymentsStore } = require('../paymentsStore');
const { PREMIUM_PRICE, CURRENCY } = require('../plan');

/**
 * POST /payments/create
 * Creates a new payment intent/order
 * Body: { planType }
 */
router.post('/create', authMiddleware, async (req, res) => {
    const { planType } = req.body || {};
    const consumerId = req.user.consumerId;

    if (planType !== 'premium') {
        return res.status(400).json({ error: 'Invalid plan type' });
    }

    try {
        const consumer = await findConsumer(consumerId);
        if (!consumer) return res.status(404).json({ error: 'Consumer not found' });
        if (consumer.isPremium) return res.status(409).json({ error: 'You already have Premium' });

        // One open payment per person: a new one replaces the last
        for (const [id, payment] of Object.entries(paymentsStore)) {
            if (payment.consumerId === consumerId) delete paymentsStore[id];
        }

        const paymentId = crypto.randomBytes(8).toString('hex');
        paymentsStore[paymentId] = { consumerId, planType, status: 'pending' };

        res.json({
            message: 'Payment created',
            paymentId,
            amount: PREMIUM_PRICE,
            currency: CURRENCY
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error creating payment' });
    }
});

/**
 * POST /payments/verify
 * Verify payment and update premium status
 * Body: { paymentId }
 */
router.post('/verify', authMiddleware, async (req, res) => {
    const { paymentId } = req.body || {};
    const consumerId = req.user.consumerId;

    if (typeof paymentId !== 'string' || !Object.hasOwn(paymentsStore, paymentId)) {
        return res.status(400).json({ error: 'Invalid payment ID' });
    }

    if (paymentsStore[paymentId].consumerId !== consumerId) {
        return res.status(403).json({ error: 'Payment does not belong to this user' });
    }

    try {
        // Simulate verification success, then update consumer to premium
        const [result] = await db.query('UPDATE Consumers SET isPremium = 1 WHERE Consumer_ID = ?', [consumerId]);
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Consumer not found' });
        delete paymentsStore[paymentId]; // a payment counts once

        res.json({
            message: 'Payment verified, premium activated',
            consumerId,
            token: signToken({ consumerId, role: 'consumer' })
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error during premium activation' });
    }
});

/**
 * GET /payments/status
 * Check if current consumer is premium
 */
router.get('/status', authMiddleware, async (req, res) => {
    const consumerId = req.user.consumerId;

    try {
        const consumer = await findConsumer(consumerId);
        if (!consumer) return res.status(404).json({ error: 'Consumer not found' });

        res.json({ consumerId, isPremium: !!consumer.isPremium });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});

module.exports = router;
