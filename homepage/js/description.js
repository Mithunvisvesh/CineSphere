// js/description.js
// The page of one movie: description.html?movie=<slug>. Loaded by js/app.js once
// the user is known. The server decides whether this user may see it.
const user = CineSphere.user;
const { escapeHtml, posterUrl, api } = CineSphere;
const movieContent = document.getElementById('movie-content');
const slug = new URLSearchParams(window.location.search).get('movie');

function renderStars(rating) {
    const halves = Math.round(rating); // out of 10, so one star is two
    return [1, 2, 3, 4, 5].map((star) => {
        const icon = halves >= star * 2 ? 'star-fill' : halves === star * 2 - 1 ? 'star-half' : 'star';
        return `<i class="bi bi-${icon}"></i>`;
    }).join('');
}

// Only addresses that open a web page or a file in the site
const safeUrl = (address) => (/^(https?:|[\w./-]+$)/i.test(address || '') ? CineSphere.url(address) : '');

const section = (title, content, id = '') => (content ? `
    <div class="mb-5" ${id ? `id="${id}"` : ''}>
        <h3 class="fw-bold border-bottom pb-2">${title}</h3>
        ${content}
    </div>` : '');

const detail = (name, value) => (value ? `<p><strong>${name}:</strong> ${escapeHtml(value)}</p>` : '');

function platformLinks(platforms, className, action) {
    if (platforms.length === 0) return '';
    return `<div class="d-flex flex-wrap gap-3 mt-3">${platforms.map(({ name, url, logo }) => {
        const label = logo
            ? `<img src="${escapeHtml(posterUrl(logo))}" alt="${escapeHtml(name)}" title="${action} ${escapeHtml(name)}">`
            : escapeHtml(name);
        return safeUrl(url)
            ? `<a href="${escapeHtml(safeUrl(url))}" target="_blank" rel="noopener" class="${className}">${label}</a>`
            : `<span class="badge bg-secondary fs-6 align-self-center">${label}</span>`;
    }).join('')}</div>`;
}

function trailer(address) {
    const source = safeUrl(address);
    if (!source) return '';
    const player = /\.mp4$/i.test(source)
        ? `<video src="${escapeHtml(source)}" controls muted preload="metadata"></video>`
        : `<iframe src="${escapeHtml(source)}" title="Trailer" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    return `
        <div class="mt-4">
            <h5 class="fw-bold mb-3">Trailer</h5>
            <div class="ratio ratio-16x9">${player}</div>
        </div>`;
}

function renderMoviePage(movie) {
    const title = escapeHtml(movie.Movie_Name);
    const poster = escapeHtml(posterUrl(movie.Poster_URL));
    const genres = movie.Genre.split(',').map((genre) => genre.trim()).filter(Boolean);
    const isAdmin = user.role === 'Admin';
    document.title = `${movie.Movie_Name} | CineSphere`;

    const facts = [
        movie.Rating && `<span class="star-rating me-2">${renderStars(movie.Rating)}</span><span>${movie.Rating}/10</span>`,
        `<span>${escapeHtml(movie.certificate || (movie.minimumAge ? `Ages ${movie.minimumAge}+` : 'For everyone'))}</span>`,
        movie.runtime && `<span>${escapeHtml(movie.runtime)}</span>`
    ].filter(Boolean).join('<span class="mx-2">|</span>');

    movieContent.innerHTML = `
        <div class="container mt-3">
            <nav aria-label="breadcrumb">
                <ol class="breadcrumb">
                    <li class="breadcrumb-item"><a href="main.html">Home</a></li>
                    <li class="breadcrumb-item active" aria-current="page">${title}</li>
                </ol>
            </nav>
        </div>
        <div class="movie-banner">
            <div class="container">
                <div class="row align-items-center">
                    <div class="col-md-3 text-center text-md-start">
                        <div class="poster-container">
                            <img src="${poster}" alt="${title} Poster" class="img-fluid movie-poster">
                        </div>
                        ${isAdmin ? `
                        <button class="btn btn-lg edit-movie-btn mt-3" id="editMovieBtn">
                            <i class="bi bi-pencil-fill"></i> EDIT MOVIE
                        </button>` : ''}
                    </div>
                    <div class="col-md-9 mt-3 mt-md-0 movie-content">
                        <h1 class="display-4 fw-bold text-break">${title} ${movie.Year ? `<span class="fs-4">(${escapeHtml(movie.Year)})</span>` : ''}</h1>
                        <div class="d-flex flex-wrap align-items-center mb-2">${facts}</div>
                        <div class="mb-3">
                            ${genres.map((genre) => `<span class="badge bg-primary genre-badge">${escapeHtml(genre)}</span>`).join('')}
                        </div>
                        <p class="lead">${escapeHtml(movie.Details)}</p>
                    </div>
                </div>
            </div>
        </div>
        <div class="container my-5">
            <div class="row">
                <!-- Left Column - Poster and Buttons -->
                <div class="col-md-4 mb-4">
                    <div class="card shadow-sm">
                        <div class="poster-container">
                            <img src="${poster}" class="card-img-top" alt="">
                            ${movie.isPremium ? '<div class="premium-badge"><i class="bi bi-gem"></i> Premium</div>' : ''}
                        </div>
                        <div class="card-body text-center">
                            <button class="btn btn-danger btn-lg w-100 mb-3" id="watchNowBtn">
                                <i class="bi bi-play-fill"></i> Watch Now
                            </button>
                            ${isAdmin ? '' : `
                            <button class="btn btn-watchlist btn-lg w-100 mb-3" id="watchlistBtn"></button>
                            <button class="btn btn-outline-secondary btn-lg w-100 mb-3" id="rateBtn"></button>`}
                            <button class="btn btn-outline-secondary btn-lg w-100" id="shareBtn">
                                <i class="bi bi-share"></i> Share
                            </button>
                            <p id="pageMessage" class="mt-3 mb-0" role="status"></p>
                        </div>
                    </div>
                    ${trailer(movie.trailerUrl)}
                </div>

                <!-- Right Column - Movie Details -->
                <div class="col-md-8">
                    ${section('Synopsis', movie.synopsis && `<p>${escapeHtml(movie.synopsis)}</p>`)}
                    ${section('Details', [
                        detail('Director', movie.director),
                        detail('Writers', movie.writers.join(', ')),
                        detail('Stars', movie.actors.slice(0, 3).map((actor) => actor.Actor_Name).join(', ')),
                        detail('Release Date', movie.releaseDate),
                        detail('Country', movie.country),
                        detail('Language', movie.languages.join(', '))
                    ].join(''))}
                    ${section('Available On', platformLinks(movie.streaming, 'streaming-platform', 'Watch on'), 'streamingSection')}
                    ${section('Book Tickets', platformLinks(movie.theaters, 'theater-platform', 'Book tickets on'), 'theaterSection')}
                    ${section('Cast', movie.actors.length > 0 && `
                        <div class="row">
                            ${movie.actors.map((actor) => `
                                <div class="col-6 col-md-3 mb-3">
                                    <div class="card h-100 cast-card">
                                        <img src="${escapeHtml(posterUrl(actor.image || 'Logo/user.png'))}" data-fallback="Logo/user.png" class="card-img-top" alt="">
                                        <div class="card-body">
                                            <h6 class="card-title mb-0">${escapeHtml(actor.Actor_Name)}</h6>
                                            <small class="text-muted">${escapeHtml(actor.character)}</small>
                                        </div>
                                    </div>
                                </div>`).join('')}
                        </div>`)}
                    ${section('User Reviews', movie.reviews.map((review) => `
                        <div class="card mb-3 review-card">
                            <div class="card-body">
                                <div class="d-flex justify-content-between mb-2">
                                    <h5 class="card-title mb-0">${escapeHtml(review.title)}</h5>
                                    <span class="star-rating">${renderStars(review.rating)}</span>
                                </div>
                                <h6 class="text-muted mb-3">by ${escapeHtml(review.author)}</h6>
                                <p class="card-text">${escapeHtml(review.content)}</p>
                            </div>
                        </div>`).join(''))}
                </div>
            </div>

            <!-- Recommended Movies -->
            ${section('You Might Also Like', movie.recommendations.length > 0 && `
                <div class="row mt-4">
                    ${movie.recommendations.map((rec) => `
                        <div class="col-6 col-md-3 mb-3 rec-card" data-slug="${escapeHtml(rec.Slug)}" tabindex="0" role="link" style="cursor:pointer">
                            <div class="card h-100">
                                <img src="${escapeHtml(posterUrl(rec.Poster_URL))}" class="card-img-top" alt="">
                                <div class="card-body">
                                    <h6 class="card-title">${escapeHtml(rec.Movie_Name)}</h6>
                                    ${rec.Rating ? `<div class="star-rating small">${renderStars(rec.Rating)}</div>` : ''}
                                </div>
                            </div>
                        </div>`).join('')}
                </div>`)}
        </div>`;

    if (movie.bannerImage) {
        movieContent.querySelector('.movie-banner').style.backgroundImage = `url("${CineSphere.url(movie.bannerImage)}")`;
    }
    connectButtons(movie);
}

function connectButtons(movie) {
    const message = document.getElementById('pageMessage');

    document.getElementById('editMovieBtn')?.addEventListener('click', () => MovieForm.edit(movie, load));

    // Watch Now goes to the places that show it
    document.getElementById('watchNowBtn').addEventListener('click', () => {
        const places = document.getElementById('streamingSection') || document.getElementById('theaterSection');
        if (places) places.scrollIntoView({ behavior: 'smooth' });
        else message.textContent = `No streaming or theater options available for ${movie.Movie_Name}.`;
    });

    document.getElementById('shareBtn').addEventListener('click', async () => {
        const link = Movies.pageOf(movie.Slug);
        try {
            if (navigator.share) {
                await navigator.share({ title: `Watch ${movie.Movie_Name} on CineSphere`, url: link });
            } else {
                await navigator.clipboard.writeText(link);
                message.textContent = 'Link copied to clipboard!';
            }
        } catch (error) {
            if (error.name !== 'AbortError') message.textContent = `Copy this link: ${link}`;
        }
    });

    if (user.role === 'Admin') return;

    const watchlistBtn = document.getElementById('watchlistBtn');
    const rateBtn = document.getElementById('rateBtn');
    const showState = () => {
        const isListed = Movies.watchlist().includes(movie.Slug);
        watchlistBtn.innerHTML = isListed
            ? '<i class="bi bi-check"></i> In Your Watchlist'
            : '<i class="bi bi-plus"></i> Add to Watchlist';
        watchlistBtn.setAttribute('aria-pressed', String(isListed));
        const mine = Movies.ratings()[movie.Slug];
        rateBtn.innerHTML = mine
            ? `<i class="bi bi-star-fill"></i> Your Rating: ${mine.stars}/5`
            : '<i class="bi bi-star"></i> Rate This Movie';
    };
    showState();

    watchlistBtn.addEventListener('click', () => {
        const list = Movies.watchlist();
        const isListed = list.includes(movie.Slug);
        const saved = Movies.setWatchlist(isListed ? list.filter((other) => other !== movie.Slug) : [...list, movie.Slug]);
        message.textContent = !saved ? 'This browser has no room left to save your watchlist.'
            : isListed ? 'Removed from your watchlist.' : 'Added to your watchlist.';
        showState();
    });
    rateBtn.addEventListener('click', () => Movies.rate(Movies.fromServer(movie), showState));
}

function showProblem(error) {
    const needsPremium = error.code === 'PREMIUM_REQUIRED';
    document.title = 'Movie Info | CineSphere';
    movieContent.innerHTML = `
        <div class="container text-center py-5" style="min-height:50vh">
            <h1 class="h3">${needsPremium ? 'Premium Content Locked' : 'This movie cannot be shown'}</h1>
            <p role="alert">${escapeHtml(error.message)}</p>
            ${needsPremium ? '<a class="btn btn-danger" href="payment.html">Go Premium</a>' : ''}
            <a class="btn btn-outline-secondary" href="main.html">Back to all movies</a>
        </div>`;
}

async function load() {
    try {
        if (!slug) throw new Error('Choose a movie from the home page first.');
        renderMoviePage(await api(`movies/slug/${encodeURIComponent(slug)}`));
    } catch (error) {
        showProblem(error);
    }
}

// Recommendations; free users see the upgrade pop-up for premium ones
const openRecommendation = (event) => {
    const card = event.target.closest('.rec-card');
    const movie = card && movies.find((candidate) => candidate.id === card.dataset.slug);
    if (movie) Movies.open(movie);
};
movieContent.addEventListener('click', openRecommendation);
movieContent.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !event.target.closest('.rec-card')) return; // buttons and links work by themselves
    event.preventDefault();
    openRecommendation(event);
});

let movies = [];
Movies.initSearch(() => movies);
Movies.loadAll().then((all) => { movies = all; load(); }, showProblem);
