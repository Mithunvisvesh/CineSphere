// watchlist.js
// The titles this account saved, kept in this browser. Loaded by js/app.js once
// the user is known.
const user = CineSphere.user;
const { escapeHtml } = CineSphere;

let movies = []; // everything in the database

const watchlist = document.getElementById('watchlist');
const searchInput = document.getElementById('searchInput');
const searchGenre = document.getElementById('searchGenre');
const searchResults = document.getElementById('searchResults');
const findMovie = (id) => movies.find((movie) => movie.id === id);

function showToast(message) {
    document.querySelector('.toast')?.remove();
    const toast = document.createElement('div');
    toast.className = 'toast show';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

function render() {
    const listed = Movies.watchlist().map(findMovie).filter(Boolean); // skips titles deleted since
    const favorites = Movies.favorites();
    watchlist.innerHTML = listed.map((movie) => {
        const isFavorite = favorites.includes(movie.id);
        const stars = Math.round((movie.rating || 0) / 2);
        return `
        <div class="movie-card" data-id="${escapeHtml(movie.id)}">
            <a href="${escapeHtml(Movies.pageOf(movie.id))}" data-open><img src="${escapeHtml(movie.img)}" alt="Open ${escapeHtml(movie.title)}"></a>
            <div class="movie-details">
                <div class="movie-title">${escapeHtml(movie.title)}</div>
                <div class="movie-info">
                    ${movie.rating ? `<p><strong>Rating:</strong> ${movie.rating} <span class="stars">${'★'.repeat(stars)}</span></p>` : ''}
                    <p><strong>Genre:</strong> ${escapeHtml(movie.genre)}</p>
                    ${movie.year ? `<p><strong>Year:</strong> ${escapeHtml(movie.year)}</p>` : ''}
                </div>
                <div class="movie-actions">
                    <button class="btn-remove" data-remove>Remove</button>
                    <button class="btn-fav" data-favorite aria-pressed="${isFavorite}">${isFavorite ? '★ Favorite' : '☆ Favorite'}</button>
                </div>
            </div>
        </div>`;
    }).join('') || '<p class="empty">Your watchlist is empty. Search above, or use “Add to Watchlist” on a movie’s page.</p>';
}

function addMovie(movie) {
    const listed = Movies.watchlist();
    if (listed.includes(movie.id)) return showToast(`${movie.title} is already in your watchlist!`);
    if (!Movies.setWatchlist([...listed, movie.id])) return showToast('This browser has no room left to save your watchlist.');
    render();
    showToast(`${movie.title} added to watchlist!`);
}

watchlist.addEventListener('click', (event) => {
    const id = event.target.closest('.movie-card')?.dataset.id;
    if (!id) return;
    if (event.target.closest('[data-open]')) {
        event.preventDefault();
        Movies.open(findMovie(id));
    } else if (event.target.closest('[data-remove]')) {
        Movies.setWatchlist(Movies.watchlist().filter((other) => other !== id));
        Movies.setFavorites(Movies.favorites().filter((other) => other !== id));
        render();
    } else if (event.target.closest('[data-favorite]')) {
        const favorites = Movies.favorites();
        Movies.setFavorites(favorites.includes(id) ? favorites.filter((other) => other !== id) : [...favorites, id]);
        render();
        watchlist.querySelector(`[data-id="${CSS.escape(id)}"] [data-favorite]`).focus();
    }
});

// --- Adding titles: only from the rows this user sees on the home page ---
const allowed = () => movies.filter((movie) => Movies.visibleShelves(user).includes(movie.shelf));

function addRandomMovie() {
    if (movies.length === 0) return showToast('The movies are not loaded yet. Please try again.');
    const listed = Movies.watchlist();
    const available = allowed().filter((movie) => !listed.includes(movie.id));
    if (available.length === 0) return showToast('All available movies are already in your watchlist!');
    addMovie(available[Math.floor(Math.random() * available.length)]);
}

function search() {
    const text = searchInput.value.trim().toLowerCase();
    if (!text) return searchResults.classList.remove('active');
    const found = allowed()
        .filter((movie) => (searchGenre.value === 'All' || movie.shelf === searchGenre.value) && Movies.matches(movie, text))
        .slice(0, 8);
    searchResults.innerHTML = found.map((movie) => `
        <div class="search-result-item" data-id="${escapeHtml(movie.id)}" tabindex="0" role="button">
            <img src="${escapeHtml(movie.img)}" alt="">
            <div class="search-result-details">
                <h4>${escapeHtml(movie.title)}</h4>
                <p>${escapeHtml([movie.genre, movie.year, movie.rating && `Rating: ${movie.rating}`].filter(Boolean).join(' • '))}</p>
            </div>
        </div>`).join('') || '<div class="no-results">No movies found</div>';
    searchResults.classList.add('active');
}

function chooseResult(event) {
    const id = event.target.closest('.search-result-item')?.dataset.id;
    if (!id) return;
    addMovie(findMovie(id));
    searchResults.classList.remove('active');
    searchInput.value = '';
}

searchInput.addEventListener('input', search);
searchInput.addEventListener('focus', search);
searchGenre.addEventListener('change', search);
searchResults.addEventListener('click', chooseResult);
searchResults.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); chooseResult(event); } });
document.addEventListener('click', (event) => {
    if (!document.querySelector('.search-container').contains(event.target)) searchResults.classList.remove('active');
});

searchGenre.innerHTML = '<option value="All">All Genres</option>'
    + Movies.visibleShelves(user).map((shelf) => `<option>${shelf}</option>`).join('');

Movies.loadAll().then((all) => { movies = all; render(); }, (error) => {
    watchlist.innerHTML = `<p class="empty" role="alert">${escapeHtml(error.message)}</p>`;
});
