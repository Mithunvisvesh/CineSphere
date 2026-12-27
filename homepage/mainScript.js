// mainScript.js
// The home page after logging in. Loaded by js/app.js once the user is known.
const user = CineSphere.user;
const { escapeHtml } = CineSphere;

let movies = []; // everything in the database

// --- Rows of movies ---
const container = document.getElementById('dynamicCarousels');
let removeModeShelf = null;

function cardHtml(movie) {
  const row = (name, value) => (value ? `<tr><td>${name}</td><td>${escapeHtml(value)}</td></tr>` : '');
  return `
    <div class="item" data-movie-id="${escapeHtml(movie.id)}" tabindex="0" role="link" style="cursor:pointer">
      <img src="${escapeHtml(movie.img)}" class="avatar" alt="">
      <div class="content">
        <table width="100%" cellspacing="0">
          ${row('Title', movie.title)}
          ${row('Rating', movie.rating)}
          ${row('Lang', movie.lang)}
          ${movie.isPremium ? '<tr><td colspan="2" class="nameGroup" style="color: #D84040;">Premium</td></tr>' : ''}
        </table>
      </div>
    </div>`;
}

function renderShelves() {
  container.innerHTML = '';
  for (const shelf of Movies.visibleShelves(user)) {
    const onShelf = movies.filter((movie) => movie.shelf === shelf);
    if (onShelf.length === 0 && user.role !== 'Admin') continue;

    const block = document.createElement('div');
    block.className = `trending ${shelf}`;
    block.innerHTML = `
      <div class="trending-header">
        <h2>${shelf} Movies</h2>
        <div class="direction">
          ${user.role === 'Admin' ? `
            <button class="addBtn" aria-label="Add to ${shelf}" title="Add a movie">＋</button>
            <button class="remBtn" aria-label="Remove from ${shelf}" title="Choose a movie to delete" aria-pressed="false">－</button>` : ''}
          <button class="arrow" data-step="-1" aria-label="Back">‹</button>
          <button class="arrow" data-step="1" aria-label="Forward">›</button>
        </div>
      </div>
      <div id="formList_${shelf}" class="formList">
        <div id="list_${shelf}">${onShelf.map(cardHtml).join('') || '<p style="color:white;padding:20px">No movies here yet.</p>'}</div>
      </div>`;
    container.appendChild(block);

    block.querySelectorAll('.arrow').forEach((arrow) => {
      arrow.onclick = () => {
        const width = block.querySelector('.item')?.offsetWidth || 0;
        block.querySelector('.formList').scrollLeft += width * arrow.dataset.step;
      };
    });
    if (user.role === 'Admin') {
      block.querySelector('.addBtn').onclick = () => MovieForm.add(shelf, refresh);
      block.querySelector('.remBtn').onclick = () => setRemoveMode(removeModeShelf === shelf ? null : shelf);
    }
  }
  setRemoveMode(null);
}

// In remove mode, clicking a movie in that row deletes it instead of opening it
function setRemoveMode(shelf) {
  removeModeShelf = shelf;
  container.querySelectorAll('.trending').forEach((block) => {
    const isOn = shelf !== null && block.classList.contains(shelf);
    block.style.backgroundColor = isOn ? '#540202' : '';
    block.querySelector('.remBtn')?.setAttribute('aria-pressed', String(isOn));
    const heading = block.querySelector('h2');
    heading.textContent = heading.textContent.replace(' – click one to delete it', '') + (isOn ? ' – click one to delete it' : '');
  });
}

async function refresh() {
  movies = await Movies.loadAll();
  renderShelves();
  trimCarousels();
}

// The big carousel and the spinning posters are written in main.html; leave out
// titles that are not in this account's list, and use the same rating everywhere
function trimCarousels() {
  document.querySelectorAll('.carousel [data-movie-id], .banner [data-movie-id]').forEach((element) => {
    const movie = movies.find((candidate) => candidate.id === element.dataset.movieId);
    if (!movie) return element.remove();
    const rating = element.querySelector('.rating');
    if (rating) {
      rating.textContent = `${movie.rating} ⭐`;
      rating.hidden = !movie.rating;
    }
  });
  document.querySelector('.carousel').hidden = !document.querySelector('.carousel .list .item');
  const hasPosters = document.querySelector('.banner .itemOfBanner') !== null;
  document.querySelectorAll('.category, .banner').forEach((part) => { part.hidden = !hasPosters; });
}

// Any movie on the page: open it, or delete it in remove mode
document.addEventListener('click', (event) => {
  const card = event.target.closest('[data-movie-id]');
  if (!card) return;
  const movie = movies.find((candidate) => candidate.id === card.dataset.movieId);
  if (!movie) return;
  const row = card.closest('.trending');
  if (removeModeShelf && row?.classList.contains(removeModeShelf)) MovieForm.remove(movie, refresh);
  else Movies.open(movie);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !event.target.matches('[data-movie-id]')) return;
  event.preventDefault(); // or the same key press would also push a button in the pop-up
  event.target.click();
});

// --- Big carousel ---
const carouselDom = document.querySelector('.carousel');
const SliderDom = carouselDom.querySelector('.list');
const thumbnailBorderDom = carouselDom.querySelector('.thumbnail');
const nextDom = document.getElementById('next');
const prevDom = document.getElementById('prev');
const timeAutoNext = 30000;
let runTimeOut;
let runNextAuto;

function showSlider(type) {
  const SliderItems = SliderDom.querySelectorAll('.item');
  const ThumbItems = thumbnailBorderDom.querySelectorAll('.item');
  if (SliderItems.length > 1) {
    if (type === 'next') {
      SliderDom.appendChild(SliderItems[0]);
      thumbnailBorderDom.appendChild(ThumbItems[0]);
    } else {
      SliderDom.prepend(SliderItems[SliderItems.length - 1]);
      thumbnailBorderDom.prepend(ThumbItems[ThumbItems.length - 1]);
    }
  }
  startTimer(type);
}

// Restarts the progress bar and the wait for the next slide
function startTimer(type) {
  carouselDom.classList.remove('next', 'prev');
  void carouselDom.offsetWidth;
  carouselDom.classList.add(type);
  clearTimeout(runTimeOut);
  runTimeOut = setTimeout(() => carouselDom.classList.remove('next', 'prev'), timeAutoNext);
  clearTimeout(runNextAuto);
  runNextAuto = setTimeout(() => showSlider('next'), timeAutoNext);
}

nextDom.addEventListener('click', () => showSlider('next'));
prevDom.addEventListener('click', () => showSlider('prev'));

// --- Small things ---
function topFunction() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
Movies.initSearch(() => movies);
refresh().then(() => {
  const first = thumbnailBorderDom.querySelector('.item');
  if (first) thumbnailBorderDom.appendChild(first);
  startTimer('next');
}).catch((error) => {
  container.innerHTML = `<p role="alert" style="color:white;text-align:center;padding:40px">${escapeHtml(error.message)}</p>`;
});
