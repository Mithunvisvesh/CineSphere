const jwt = require('jsonwebtoken');
const { findAdmin } = require('../accounts');

function signToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '2h' });
}

// Puts the token's payload (id and role) on req.user, or answers 401.
function requireLogin(req, res, next) {
  const [scheme, token] = (req.headers['authorization'] || '').split(' '); // "Bearer <token>"
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'Please log in' });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ error: 'Your login has expired. Please log in again.' });
  }
  next();
}

function requireRole(role) {
  return [requireLogin, async (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ error: 'Access denied' });
    // A deleted admin loses access at once, not when the token runs out
    if (role === 'admin' && !(await findAdmin(req.user.adminId))) {
      return res.status(401).json({ error: 'This account no longer exists' });
    }
    next();
  }];
}

module.exports = {
  signToken,
  requireLogin,
  authMiddleware: requireRole('consumer'),
  authenticateAdmin: requireRole('admin')
};
