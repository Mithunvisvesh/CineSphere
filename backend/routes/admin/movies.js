const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const db = require('../../db');
const { authenticateAdmin } = require('../../middleware/auth');
const { summary, splitList, AGE_CHOICES } = require('../../catalogue');

// Longest value each column holds (see schema.js)
const LIMITS = { Movie_Name: 255, genre: 50, Booking_Platform: 255, OTTs: 255, Details: 5000, Poster_URL: 500 };
const LISTS = ['genre', 'Booking_Platform', 'OTTs'];
const REQUIRED = { Movie_Name: 'Title', genre: 'Genre', Details: 'Description' };

// A web address, or a picture inside homepage/
const POSTER = /^(https?:\/\/[^\s"'<>\\]+|[\w./ -]+\.(png|jpe?g|gif|svg|webp))$/i;

// Reads a movie from the request: { movie } if it can be saved, or { error }.
function readMovie(body) {
  const movie = {};
  for (const [field, limit] of Object.entries(LIMITS)) {
    const value = body[field] ?? '';
    if (typeof value !== 'string') return { error: `${field} must be text` };
    // Lists are stored as "a, b", so measure them the way they are stored
    movie[field] = LISTS.includes(field) ? splitList(value).join(', ') : value.trim();
    if (REQUIRED[field] && !movie[field]) return { error: `${REQUIRED[field]} is required` };
    if (movie[field].length > limit) return { error: `${REQUIRED[field] || field} is too long (at most ${limit} characters)` };
  }
  if (movie.Poster_URL && !POSTER.test(movie.Poster_URL)) {
    return { error: 'Poster must be a web address (http or https) or an image file in the site' };
  }

  const isPremium = body.isPremium ?? false;
  if (![true, false, 0, 1].includes(isPremium)) return { error: 'isPremium must be true or false' };
  movie.isPremium = isPremium ? 1 : 0;

  // Left out: the certificate decides, and without one it is 17
  movie.Min_Age = body.Min_Age ?? null;
  if (movie.Min_Age !== null && !AGE_CHOICES.includes(movie.Min_Age)) {
    return { error: `Min_Age must be one of ${AGE_CHOICES.join(', ')}` };
  }

  const actors = body.actors ?? [];
  if (!Array.isArray(actors) || !actors.every((name) => typeof name === 'string' && name.trim().length <= 255)) {
    return { error: 'actors must be a list of names' };
  }
  // Each actor once, whatever the spelling: "tom hanks" and "Tom Hanks" are one person
  const names = new Map();
  for (const name of actors.map((actor) => actor.trim()).filter(Boolean)) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  movie.actors = [...names.values()];
  return { movie };
}

// "The Lion King" → "the-lion-king-1f9c03ab". The random end keeps a new movie from
// ever getting the Slug of a deleted one, whose ratings people may still have saved.
function newSlug(title) {
  const base = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, 200).replace(/^-|-$/g, '') || 'movie';
  return `${base}-${crypto.randomBytes(4).toString('hex')}`;
}

// Link the actors to a movie, adding the ones that are not in Actors yet
async function linkActors(connection, movieId, actors) {
  for (const actorName of actors) {
    const [existing] = await connection.query(
      `SELECT Actor_ID FROM Actors WHERE Actor_Name = ?`,
      [actorName]
    );

    let actorId;
    if (existing.length > 0) {
      actorId = existing[0].Actor_ID;
    } else {
      const [actorResult] = await connection.query(
        `INSERT INTO Actors (Actor_Name) VALUES (?)`,
        [actorName]
      );
      actorId = actorResult.insertId;
    }

    // Two spellings can still be one name to MySQL ("Zoe" and "Zoë")
    const [linked] = await connection.query(
      `SELECT Actor_ID FROM Acts_in WHERE Movie_ID = ? AND Actor_ID = ?`,
      [movieId, actorId]
    );
    if (linked.length === 0) {
      await connection.query(
        `INSERT INTO Acts_in (Movie_ID, Actor_ID) VALUES (?, ?)`,
        [movieId, actorId]
      );
    }
  }
}

// MySQL would read '12abc' as 12, so only whole numbers count as an ID
router.param('id', (req, res, next, id) => {
  if (!/^\d+$/.test(id)) return res.status(404).json({ error: 'Movie not found' });
  next();
});

// Runs work(connection) as one transaction: all of it is saved, or none of it.
// Saves take turns. Otherwise two at the same moment would both find that an actor
// is missing, and both add them.
let lastSave = Promise.resolve();
function inTransaction(work) {
  const save = lastSave.then(async () => {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const result = await work(connection);
      await connection.commit();
      return result;
    } catch (err) {
      // If the connection itself broke, this fails too and MySQL has already undone the work
      await connection.rollback().catch(() => {});
      throw err;
    } finally {
      connection.release();
    }
  });
  lastSave = save.catch(() => {});
  return save;
}

// GET all movies (admin)
router.get('/', authenticateAdmin, async (req, res) => {
  try {
    const [movies] = await db.query('SELECT * FROM Movies ORDER BY Movie_ID');
    res.json(movies.map(summary));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// GET single movie by ID
router.get('/:id', authenticateAdmin, async (req, res) => {
  const movieId = req.params.id;
  try {
    const [rows] = await db.query('SELECT * FROM Movies WHERE Movie_ID = ?', [movieId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Movie not found' });
    res.json(summary(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// POST create new movie + actors
router.post('/', authenticateAdmin, async (req, res) => {
  const { movie, error } = readMovie(req.body || {});
  // ✅ `actors` should be an array of strings: ["Tom Cruise", "Emily Blunt"]
  if (error) return res.status(400).json({ error });

  try {
    const slug = newSlug(movie.Movie_Name);
    const movieId = await inTransaction(async (connection) => {
      // 1️⃣ Insert movie
      const [movieResult] = await connection.query(
        `INSERT INTO Movies 
         (Slug, Movie_Name, Genre, isPremium, Booking_Platform, OTTs, Details, Poster_URL, Min_Age)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [slug, movie.Movie_Name, movie.genre, movie.isPremium, movie.Booking_Platform, movie.OTTs,
          movie.Details, movie.Poster_URL || null, movie.Min_Age]
      );

      // 2️⃣ Insert actors and map them to this movie
      await linkActors(connection, movieResult.insertId, movie.actors);
      return movieResult.insertId;
    });
    res.status(201).json({ message: 'Movie and actors added successfully', Movie_ID: movieId, Slug: slug });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error during insert' });
  }
});

// PUT update movie + actors
router.put('/:id', authenticateAdmin, async (req, res) => {
  const movieId = req.params.id;
  const { movie, error } = readMovie(req.body || {});
  if (error) return res.status(400).json({ error });

  try {
    const isFound = await inTransaction(async (connection) => {
      // 1️⃣ Update movie details. The Slug stays the same, so links keep working
      const [result] = await connection.query(
        `UPDATE Movies SET 
         Movie_Name = ?, 
         Genre = ?, 
         isPremium = ?, 
         Booking_Platform = ?, 
         OTTs = ?, 
         Details = ?,
         Poster_URL = ?,
         Min_Age = ?
         WHERE Movie_ID = ?`,
        [movie.Movie_Name, movie.genre, movie.isPremium, movie.Booking_Platform, movie.OTTs,
          movie.Details, movie.Poster_URL || null, movie.Min_Age, movieId]
      );
      if (result.affectedRows === 0) return false;

      // 2️⃣ Clear old associations, then link the new ones
      await connection.query(`DELETE FROM Acts_in WHERE Movie_ID = ?`, [movieId]);
      await linkActors(connection, movieId, movie.actors);
      return true;
    });
    if (!isFound) return res.status(404).json({ error: 'Movie not found' });
    res.json({ message: 'Movie and actors updated successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error during update' });
  }
});

// DELETE movie
router.delete('/:id', authenticateAdmin, async (req, res) => {
  const movieId = req.params.id;

  try {
    const [result] = await db.query('DELETE FROM Movies WHERE Movie_ID = ?', [movieId]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Movie not found' });
    res.json({ message: 'Movie deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

module.exports = router;
