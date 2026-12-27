//routes/actors.js
const express = require('express');
const router = express.Router();
const { requireLogin } = require('../middleware/auth');
const { openMovie, actorsOf } = require('../access');

// GET actors for a specific movie
router.get('/movie/:movieId', requireLogin, async (req, res) => {
  try {
    const movie = await openMovie(req, res, 'Movie_ID', req.params.movieId);
    if (movie) res.json(await actorsOf(movie.Movie_ID));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

module.exports = router;
