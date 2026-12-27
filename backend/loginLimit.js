// backend/loginLimit.js
// Slows down password guessing: after 10 wrong passwords for one account from one
// address, that account and address have to wait. Kept in memory, so a restart clears it.
const crypto = require('crypto');
const LIMIT = 10;
const WAIT = 15 * 60 * 1000;

// A table of fixed size (about 1 MB): each account and address always lands in the same
// place. So the memory cannot be filled up, and nobody can push out another count. Two
// can share a place, but that is rare, and the secret keeps anyone from aiming for it.
const PLACES = 2 ** 17;
const counts = new Uint8Array(PLACES);
const until = new Float64Array(PLACES);
const secret = crypto.randomBytes(32);

const placeOf = (req, name) => crypto.createHmac('sha256', secret).update(`${req.ip} ${name}`).digest().readUInt32LE() % PLACES;

// Counts an attempt before the password is checked, so many at once count too.
// Returns false (and answers the request) if there were too many.
function mayTry(req, res, name) {
  const now = Date.now();
  const place = placeOf(req, name);
  if (until[place] <= now) {
    counts[place] = 0;
    until[place] = now + WAIT;
  }
  if (counts[place] >= LIMIT) {
    res.set('Retry-After', String(Math.ceil((until[place] - now) / 1000)));
    res.status(429).json({ error: 'Too many wrong passwords. Please try again in 15 minutes.' });
    return false;
  }
  counts[place] += 1;
  return true;
}

function forget(req, name) {
  counts[placeOf(req, name)] = 0;
}

module.exports = { mayTry, forget, LIMIT, WAIT };
