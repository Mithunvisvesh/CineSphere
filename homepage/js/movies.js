// js/movies.js
// Movies as the pages use them: which row they belong to, who sees which row,
// search, opening a title, ratings, and the pop-ups. Needs js/app.js.
const Movies = (() => {
  const { api, url, escapeHtml, posterUrl, saved, save } = CineSphere;

  const SHELVES = ['Disney', 'Anime', 'Action', 'Horror', 'Sitcom', 'Documentary'];
  const FEATURED = 'Featured';

  // The database says "Animation, Adventure", not which row a title is in, so the
  // built-in titles are listed here. Anything else, also a built-in title that got
  // another name, goes by its genre.
  const BUILT_IN = {
    Disney: ['frozen', 'toy-story', 'the-lion-king', 'tangled', 'wreck-it-ralph'],
    Anime: ['tokyo-ghoul', 'mobile-suit-gundame', 'horimiya', 'neon-genesis-evangelion', 'berserk'],
    Action: ['the-batman', 'john-wick', 'avengers-endgame', 'x-men', 'spider-man'],
    Horror: ['annabelle', 'rings', 'the-conjuring', 'haunting-of-the-bly-manor', 'the-grudge'],
    Sitcom: ['friends', 'the-big-bang-theory', 'the-modern-family', 'how-i-met-your-mother', 'brooklyn-99'],
    Documentary: ['cunk-on-earth', 'facing-ali', 'how-to-rob-a-bank', 'house-of-secrets', 'curry-and-cyanide'],
    [FEATURED]: ['mandalorian', 'inception', 'harry-potter', 'the-great-gatsby']
  };
  const shelfBySlug = new Map(Object.entries(BUILT_IN).flatMap(([shelf, slugs]) => slugs.map((slug) => [slug, shelf])));

  function shelfOf(row) {
    const genres = (row.Genre || '').split(',').map((genre) => genre.trim().toLowerCase());
    return (row.isBuiltIn && shelfBySlug.get(row.Slug))
      || SHELVES.find((shelf) => shelf.toLowerCase() === genres[0])
      || SHELVES.find((shelf) => genres.includes(shelf.toLowerCase()))
      || FEATURED;
  }

  // The first and last age that sees each row
  const ROW_AGES = {
    Disney: [0, 12], Anime: [0, 19], Action: [13, 39], Horror: [20, 39],
    Sitcom: [40, Infinity], Documentary: [40, Infinity], [FEATURED]: [13, Infinity]
  };
  const visibleShelves = (user) => [...SHELVES, FEATURED].filter((shelf) => (
    user.role === 'Admin' || (user.age >= ROW_AGES[shelf][0] && user.age <= ROW_AGES[shelf][1])));

  // Who finds a movie on the home page, in words for the admin
  function whoSees(shelf, minimumAge) {
    const [first, last] = ROW_AGES[shelf];
    const from = Math.max(first, minimumAge);
    if (from > last) return `Nobody will see it: the ${shelf} row is only for ages up to ${last}. Choose a lower age or another genre.`;
    const ages = last === Infinity ? `${from} and over` : from === 0 ? `up to ${last}` : `${from} to ${last}`;
    return `It will be in the ${shelf} row, for ages ${ages}.`;
  }

  const fromServer = (row) => ({
    id: row.Slug,
    movieId: row.Movie_ID,
    title: row.Movie_Name,
    genre: row.Genre || '',
    isPremium: row.isPremium,
    img: posterUrl(row.Poster_URL),
    rating: row.Rating,
    lang: row.Language,
    year: row.Year,
    shelf: shelfOf(row)
  });

  const loadAll = async () => (await api('movies')).map(fromServer);

  // --- Pop-ups ---
  function openDialog(title, content, className = '') {
    const dialog = document.createElement('dialog');
    dialog.className = `cs-dialog ${className}`;
    dialog.setAttribute('aria-label', title);
    dialog.innerHTML = `
      <button type="button" class="cs-close" aria-label="Close">&times;</button>
      <h3>${escapeHtml(title)}</h3>
      ${content}`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove());
    dialog.addEventListener('click', (event) => {
      if (event.target.closest('.cs-close, [data-close]')) dialog.close();
    });
    dialog.showModal();
    return dialog;
  }

  // Runs a dialog button's work once at a time and shows what went wrong
  async function runIn(dialog, work) {
    const buttons = dialog.querySelectorAll('.cs-actions button');
    const error = dialog.querySelector('.cs-error');
    buttons.forEach((button) => { button.disabled = true; });
    error.textContent = '';
    try {
      await work();
      dialog.close();
    } catch (problem) {
      error.textContent = problem.message;
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  function showUpgrade() {
    const dialog = openDialog('Premium Content Locked', `
      <p>Sorry, it looks like you don’t have access to our best content.</p>
      <p>You can upgrade to Premium at any time!</p>
      <div class="cs-actions">
        <button type="button" class="quiet" data-close>Maybe Later</button>
        <button type="button" data-premium>Go Premium</button>
      </div>`);
    dialog.querySelector('[data-premium]').onclick = () => CineSphere.go('payment.html');
  }

  // --- Opening a title ---
  const pageOf = (slug) => url(`description.html?movie=${encodeURIComponent(slug)}`);
  function open(movie) {
    if (movie.isPremium && CineSphere.user.role === 'FreemiumUser') return showUpgrade();
    window.location.assign(pageOf(movie.id));
  }

  // --- Search box in the shared header ---
  const matches = (movie, text) => `${movie.title} ${movie.genre} ${movie.shelf}`.toLowerCase().includes(text);

  function initSearch(movies) {
    const input = document.getElementById('siteSearch');
    const dropdown = document.getElementById('searchDropdown');
    const hide = () => { dropdown.hidden = true; };

    input.addEventListener('input', () => {
      const text = input.value.trim().toLowerCase();
      if (!text) return hide();
      const shelves = visibleShelves(CineSphere.user);
      const found = movies().filter((movie) => shelves.includes(movie.shelf) && matches(movie, text)).slice(0, 10);
      dropdown.innerHTML = found.length === 0
        ? '<li><span>No movies found</span></li>'
        : found.map((movie) => `
          <li data-slug="${escapeHtml(movie.id)}" tabindex="0" role="link">
            <img src="${escapeHtml(movie.img)}" alt="">
            <span>${escapeHtml(movie.title)}</span>
          </li>`).join('');
      dropdown.hidden = false;
    });
    const choose = (event) => {
      const item = event.target.closest('li[data-slug]');
      if (item) open(movies().find((movie) => movie.id === item.dataset.slug));
    };
    dropdown.addEventListener('click', choose);
    dropdown.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); choose(event); } });
    const box = input.closest('.cs-search');
    box.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      input.focus();
      hide();
    });
    box.addEventListener('focusout', (event) => {
      if (event.relatedTarget && !box.contains(event.relatedTarget)) hide();
    });
    document.addEventListener('click', (event) => {
      if (!input.contains(event.target) && !dropdown.contains(event.target)) hide();
    });
  }

  // --- Watchlist and ratings, kept in this browser for each account ---
  const watchlist = () => saved('watchlist', []);
  const setWatchlist = (slugs) => save('watchlist', slugs);
  const favorites = () => saved('favorites', []);
  const setFavorites = (slugs) => save('favorites', slugs);
  const ratings = () => saved('ratings', {}); // { slug: { stars: 1-5, date } }
  function setRating(slug, stars) {
    const all = { ...ratings() };
    if (stars) all[slug] = { stars, date: new Date().toISOString() };
    else delete all[slug];
    return save('ratings', all);
  }

  function rate(movie, done) {
    let stars = ratings()[movie.id]?.stars || 0;
    const dialog = openDialog(`Rate ${movie.title}`, `
      <p>How would you rate this movie?</p>
      <div class="stars-input" role="group" aria-label="Stars">
        ${[1, 2, 3, 4, 5].map((star) => `<button type="button" data-star="${star}" aria-label="${star} star${star > 1 ? 's' : ''}"></button>`).join('')}
      </div>
      <p class="cs-error" role="alert"></p>
      <div class="cs-actions">
        <button type="button" class="quiet" data-close>Cancel</button>
        <button type="button" id="saveRating">Save Rating</button>
      </div>`);
    const show = () => dialog.querySelectorAll('[data-star]').forEach((button) => {
      button.textContent = button.dataset.star <= stars ? '★' : '☆';
      button.setAttribute('aria-pressed', String(Number(button.dataset.star) === stars));
    });
    show();
    dialog.querySelector('.stars-input').addEventListener('click', (event) => {
      const button = event.target.closest('[data-star]');
      if (button) { stars = Number(button.dataset.star); dialog.querySelector('.cs-error').textContent = ''; show(); }
    });
    dialog.querySelector('#saveRating').onclick = () => runIn(dialog, async () => {
      if (!stars) throw new Error('Please select a rating first.');
      if (!setRating(movie.id, stars)) throw new Error('This browser has no room left to save the rating.');
      done();
    });
  }

  return {
    SHELVES, FEATURED, visibleShelves, shelfOf, whoSees, fromServer, loadAll, openDialog, runIn, showUpgrade, open, pageOf, matches,
    initSearch, watchlist, setWatchlist, favorites, setFavorites, ratings, setRating, rate
  };
})();
