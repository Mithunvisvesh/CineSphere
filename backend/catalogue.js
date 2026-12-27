// backend/catalogue.js
// What the database does not hold about the built-in titles (year, trailer,
// reviews and so on) comes from data/movies.json, matched on Slug. Once an admin
// gives a built-in title another name it is another movie, and gets none of it.
const { movies } = require('./data/movies.json');

const bySlug = new Map(movies.map((movie) => [movie.id, movie]));

const plain = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function extrasOf(row) {
  const extra = bySlug.get(row.Slug);
  return extra && plain(extra.title) === plain(row.Movie_Name) ? extra : null;
}

// The youngest age for a movie: what an admin chose, or else its certificate in
// movies.json, or else 17, because nobody has said it suits children.
const MINIMUM_AGE = { G: 0, PG: 0, 'TV-PG': 0, 'PG-13': 13, 'TV-14': 14, R: 17, 'TV-MA': 17 };
const AGE_CHOICES = [0, 13, 14, 17];
const certificateAge = (row) => MINIMUM_AGE[extrasOf(row)?.certificate] ?? 17;
const minimumAge = (row) => row.Min_Age ?? certificateAge(row);

// Whether an account is old enough. No known age counts as a child.
const suits = (row, account) => account.role === 'admin' || (account.age ?? 0) >= minimumAge(row);

const splitList = (text) => (text || '').split(',').map((part) => part.trim()).filter(Boolean);
const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

// Every platform the site knows, with its logo and front page.
const platforms = new Map();
for (const movie of movies) {
  for (const { name, logo, url } of [...(movie.streamingPlatforms || []), ...(movie.theaterBooking || [])]) {
    if (!platforms.has(name.toLowerCase())) {
      platforms.set(name.toLowerCase(), { name, logo, url: new URL(url).origin });
    }
  }
}

// Platform names from the database, each with this title's own link if there is one.
function withLinks(names, known = []) {
  return splitList(names).map((name) => known.find((platform) => sameName(platform.name, name))
    || platforms.get(name.toLowerCase())
    || { name, logo: null, url: null });
}

// One row for a list of movies.
function summary(row) {
  const extra = extrasOf(row);
  return {
    ...row,
    isBuiltIn: extra !== null,
    minimumAge: minimumAge(row),
    isPremium: !!row.isPremium,
    Rating: extra ? extra.rating : null,
    Language: extra ? extra.language[0] : null,
    Year: extra ? extra.year : null
  };
}

// Everything the movie page shows.
function details(row, actors) {
  const extra = extrasOf(row) || {};
  return {
    ...summary(row),
    actors: actors.map((actor) => {
      const known = (extra.cast || []).find((person) => sameName(person.name, actor.Actor_Name));
      return { ...actor, character: known ? known.character : null, image: known ? known.image : null };
    }),
    streaming: withLinks(row.OTTs, extra.streamingPlatforms),
    theaters: withLinks(row.Booking_Platform, extra.theaterBooking),
    bannerImage: extra.bannerImage || null,
    // Not next to a different age that an admin chose
    certificate: (minimumAge(row) === certificateAge(row) && extra.certificate) || null,
    runtime: extra.runtime || null,
    synopsis: extra.synopsis || null,
    director: extra.director || null,
    writers: extra.writers || [],
    releaseDate: extra.releaseDate || null,
    country: extra.country || null,
    languages: extra.language || [],
    trailerUrl: extra.trailerUrl || null,
    reviews: extra.reviews || []
  };
}

const recommendedSlugs = (row) => (extrasOf(row)?.recommendations || []).map((rec) => rec.id);

module.exports = { summary, details, minimumAge, suits, AGE_CHOICES, recommendedSlugs, splitList };
