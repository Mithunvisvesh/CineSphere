// js/yourrating.js
// The titles this account rated, kept in this browser.
const { escapeHtml } = CineSphere;
const list = document.getElementById('rating-list');
let movies = [];

function render() {
    const ratings = Movies.ratings();
    const rated = movies.filter((movie) => ratings[movie.id])
        .sort((a, b) => ratings[b.id].date.localeCompare(ratings[a.id].date));
    list.innerHTML = rated.map((movie) => {
        const { stars, date } = ratings[movie.id];
        const day = new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
        return `
        <div class="rating-card" data-id="${escapeHtml(movie.id)}">
            <div class="card-header">
                <img src="${escapeHtml(movie.img)}" alt="" class="movie-poster">
                <div class="movie-info">
                    <h2 class="movie-title">${escapeHtml(movie.title)}</h2>
                    <div class="movie-meta">
                        <span>${escapeHtml(movie.genre)}</span>
                        ${movie.lang ? `<span>${escapeHtml(movie.lang)}</span>` : ''}
                        <span class="badge ${movie.isPremium ? 'badge-premium' : 'badge-free'}">${movie.isPremium ? 'Premium' : 'Free'}</span>
                    </div>
                    <div class="rating-display">
                        <div class="stars" aria-hidden="true">${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</div>
                        <span class="rating-value">${stars} out of 5</span>
                    </div>
                </div>
            </div>
            <div class="card-body">
                <div class="rating-date">Rated on ${day}</div>
                <div class="rating-actions">
                    <button class="btn btn-outline" data-edit><i class="fas fa-edit"></i> Edit Rating</button>
                    <button class="btn btn-danger" data-delete><i class="fas fa-trash"></i> Delete Rating</button>
                </div>
            </div>
        </div>`;
    }).join('') || '<p>You have not rated any movies yet. Open a movie and choose “Rate This Movie”.</p>';
}

list.addEventListener('click', (event) => {
    const movie = movies.find((candidate) => candidate.id === event.target.closest('.rating-card')?.dataset.id);
    if (!movie) return;
    if (event.target.closest('[data-edit]')) Movies.rate(movie, render);
    if (event.target.closest('[data-delete]')) {
        const dialog = Movies.openDialog(`Delete your rating for ${movie.title}?`, `
            <p class="cs-error" role="alert"></p>
            <div class="cs-actions">
                <button type="button" class="quiet" data-close>Keep it</button>
                <button type="button" id="confirmDelete">Delete</button>
            </div>`);
        dialog.querySelector('#confirmDelete').onclick = () => Movies.runIn(dialog, async () => {
            Movies.setRating(movie.id, null);
            render();
        });
    }
});

Movies.loadAll().then((all) => { movies = all; render(); }, (error) => {
    list.innerHTML = `<p role="alert">${escapeHtml(error.message)}</p>`;
});
