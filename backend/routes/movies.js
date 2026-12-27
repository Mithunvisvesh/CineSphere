const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const { openMovie, actorsOf } = require('../access');
const { currentAccount } = require('../accounts');
const { summary, details, recommendedSlugs, suits } = require('../catalogue');

// What a list of movies shows. The rest needs Premium for premium titles.
const LIST_COLUMNS = 'Movie_ID, Slug, Movie_Name, Genre, isPremium, Poster_URL, Min_Age';

// GET all movies this account is old enough for
router.get('/', requireLogin, async (req, res) => {
  try {
    const [movies] = await db.query(`SELECT ${LIST_COLUMNS} FROM Movies ORDER BY Movie_ID`);
    const account = await currentAccount(req.user);
    if (!account) return res.status(401).json({ error: 'This account no longer exists' });
    res.json(movies.filter((movie) => suits(movie, account)).map(summary));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error while fetching movies' });
  }
});

// GET single movie by Movie_ID or by Slug + list of actors.
// Premium titles are refused here for free accounts, not only hidden on the page.
async function sendMovie(req, res, column, value) {
  try {
    // 1️⃣ Fetch movie details
    const movie = await openMovie(req, res, column, value);
    if (!movie) return;

    // 2️⃣ Fetch associated actors
    const actors = await actorsOf(movie.Movie_ID);

    // 3️⃣ Recommendations that are still in the database and suit this account
    const slugs = recommendedSlugs(movie);
    const [recommended] = slugs.length === 0 ? [[]] : await db.query(
      `SELECT ${LIST_COLUMNS} FROM Movies WHERE Slug IN (${slugs.map(() => '?').join(', ')})`,
      slugs
    );

    res.json({ ...details(movie, actors), recommendations: recommended.filter((other) => suits(other, req.account)).map(summary) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error while fetching movie details' });
  }
}

router.get('/slug/:slug', requireLogin, (req, res) => sendMovie(req, res, 'Slug', req.params.slug));
router.get('/:id', requireLogin, (req, res) => sendMovie(req, res, 'Movie_ID', req.params.id));

module.exports = router;
