// backend/access.js
// The one age and Premium check: finds a movie and decides whether this user may open it.
const db = require('./db');
const { currentAccount } = require('./accounts');
const { minimumAge, suits } = require('./catalogue');

const MOVIE_COLUMNS = 'Movie_ID, Slug, Movie_Name, Genre, isPremium, Booking_Platform, OTTs, Details, Poster_URL, Min_Age';

// Returns the movie, or answers the request with the reason it cannot be opened
// and returns null. column is 'Movie_ID' or 'Slug', never something a user sent.
async function openMovie(req, res, column, value) {
  const refuse = (status, body) => { res.status(status).json(body); return null; };

  // MySQL would read '12abc' as 12, so only whole numbers count as an ID
  if (column === 'Movie_ID' && !/^\d+$/.test(value)) return refuse(404, { error: 'Movie not found' });

  const [[movie]] = await db.query(`SELECT ${MOVIE_COLUMNS} FROM Movies WHERE ${column} = ?`, [value]);
  if (!movie) return refuse(404, { error: 'Movie not found' });

  const account = await currentAccount(req.user);
  if (!account) return refuse(401, { error: 'This account no longer exists' });
  if (!suits(movie, account)) {
    return refuse(403, { error: `This movie is for ages ${minimumAge(movie)} and over`, code: 'AGE_LIMIT' });
  }
  if (movie.isPremium && account.role !== 'admin' && !account.isPremium) {
    return refuse(403, { error: 'This movie needs Premium', code: 'PREMIUM_REQUIRED' });
  }
  req.account = account;
  return movie;
}

async function actorsOf(movieId) {
  const [actors] = await db.query(
    `SELECT a.Actor_ID, a.Actor_Name
     FROM Actors a
     JOIN Acts_in ai ON a.Actor_ID = ai.Actor_ID
     WHERE ai.Movie_ID = ?
     ORDER BY a.Actor_ID`,
    [movieId]
  );
  return actors;
}

module.exports = { openMovie, actorsOf };
