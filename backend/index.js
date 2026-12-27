const express = require('express');
const path = require('path');

const db = require('./db');
const sessionRoutes = require('./routes/session');
const moviesRoutes = require('./routes/movies');
const actorsRoutes = require('./routes/actors');
const consumersRoutes = require('./routes/consumers');
const adminMoviesRoutes = require('./routes/admin/movies');
const paymentsRoutes = require('./routes/payments');

const app = express();
const homepage = path.join(__dirname, '..', 'homepage');

app.disable('x-powered-by');

// Behind a hosting proxy every visitor seems to come from the proxy's address, and
// they would share one login limit. TRUSTED_PROXIES says how many proxies to look
// past. Not set, forwarded addresses are ignored, because anyone can make them up.
const proxies = process.env.TRUSTED_PROXIES || '0';
if (!/^\d$/.test(proxies)) throw new Error('TRUSTED_PROXIES must be a number from 0 to 9.');
app.set('trust proxy', Number(proxies));
app.use(express.json());

// Routes
app.use('/api/session', sessionRoutes);
app.use('/api/movies', moviesRoutes);
app.use('/api/actors', actorsRoutes);
app.use('/api/consumers', consumersRoutes);
app.use('/api/admin/movies', adminMoviesRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// The website: the homepage folder only, never the project root
app.use(express.static(homepage));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'The request could not be read' });
  }
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

function listen() {
  const port = process.env.PORT || 5000;
  const host = process.env.HOST || '127.0.0.1'; // this computer only, unless HOST says otherwise
  return app.listen(port, host, (err) => {
    if (err) {
      console.error(`Could not start: ${err.message}`);
      process.exit(1);
    }
    console.log(`CineSphere is running at http://localhost:${port}`);
  });
}

async function start() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not set. Add it to backend/.env (see README.md).');
  }
  try {
    await db.query('SELECT Slug, Min_Age FROM Movies LIMIT 1');
  } catch (err) {
    if (err.code === 'ER_BAD_FIELD_ERROR') {
      throw new Error('This database was made by an older version. Run: node setupDB.js (it adds what is missing, or says what to do).');
    }
    if (err.code === 'ER_BAD_DB_ERROR' || err.code === 'ER_NO_SUCH_TABLE') {
      throw new Error('The database is not set up yet. Run the setup steps in README.md.');
    }
    throw err;
  }
  listen();
}

if (require.main === module) {
  start().catch((err) => {
    console.error(`Could not start: ${err.message || err.code}`);
    process.exit(1);
  });
}

module.exports = { app, listen };
