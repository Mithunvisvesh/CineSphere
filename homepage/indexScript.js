const API_KEY = `a5aa087bd3eea2461f282368e175c38f`; // <-- Replace with your TMDB API key
const API_URL = `https://api.themoviedb.org/3/trending/movie/week?api_key=${API_KEY}`;
        
document.addEventListener("DOMContentLoaded", () => {
  fetch(API_URL)
  .then(response => response.json())
  .then(data => populateCarousel(data.results))
  .catch(err => console.error("API fetch error:", err));

  document.getElementById('next').onclick = function(){
    const widthItem = document.querySelector('.item')?.offsetWidth || 0;
    document.getElementById('formList').scrollLeft += widthItem;
  };
  document.getElementById('prev').onclick = function(){
    const widthItem = document.querySelector('.item')?.offsetWidth || 0;
    document.getElementById('formList').scrollLeft -= widthItem;
    };
});

// TMDB's texts are written by its users, so they are never used as HTML
const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

function populateCarousel(movies) {
const list = document.getElementById('list');
list.innerHTML = ''; // clear existing items

movies.forEach(movie => {
const item = document.createElement('a');
item.className = 'item';
item.href = `https://www.themoviedb.org/movie/${encodeURIComponent(movie.id)}`;
item.target = '_blank';
item.rel = 'noopener';

item.innerHTML = `
                  <img src="https://image.tmdb.org/t/p/w300${escapeHtml(movie.poster_path)}" class="avatar">
                  <div class="content">
                    <table width="100%" cellspacing="0">
                      <tr><td>Title</td><td>${escapeHtml(movie.title)}</td></tr>
                      <tr><td>Rating</td><td>${escapeHtml(movie.vote_average)}</td></tr>
                      <tr><td>Lang</td><td>${escapeHtml(movie.original_language).toUpperCase()}</td></tr>
                    </table>
                  </div>
                `;
                list.appendChild(item);
            });
        }

        
        
document.addEventListener("DOMContentLoaded", () => {
  fetch(API_URL)
    .then(response => response.json())
    .then(data => populateBanners(data.results))
    .catch(err => console.error("API fetch error:", err));
});

function populateBanners(movies) {
  const bannerlist = document.getElementById('bannerlist');
  const validMovies = movies.filter(movie => movie.backdrop_path);
  if (validMovies.length === 0) return;
  bannerlist.innerHTML = '';

  validMovies.forEach(movie => {
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.style.backgroundImage = `url('https://image.tmdb.org/t/p/w1280${encodeURI(movie.backdrop_path)}')`;
    bannerlist.appendChild(overlay);
    overlay.innerHTML=`<div class="hero-content">

            <img src = "Logo/cinesphere-high-resolution-logo-nobg_updated.png" alt = "cinesphere-high-resolution-logo-transparent">
            <h2>Your Ultimate Movie Guide</h2><!--Explore, Find, Watch.-->
            
            <p> Explore trending movies, watch trailers, and find where to watch your favorites—all in one place. </p>
            <a href="login.html" data-signed-in="main.html">Login</a>
            <a href="register.html" data-signed-in="">Register</a>
        </div>`;
  });
  greetSignedIn();

  startBannerSlideshow();
}

function startBannerSlideshow() {
  const banners = document.querySelectorAll('#bannerlist .overlay');
  let current = 0;

  banners[current].classList.add('active');

  setInterval(() => {
    banners[current].classList.remove('active');
    current = (current + 1) % banners.length;
    banners[current].classList.add('active');
  }, 4000); // 5-second interval
}

// Nothing receives the contact form, so say so instead of losing the message
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('contactForm').addEventListener('submit', (event) => {
    event.preventDefault();
    document.getElementById('contactMessage').textContent = 'This is a student demo: messages are not sent anywhere.';
  });
});

// Someone who is logged in goes on to the movies, not to the login page again
function greetSignedIn() {
  if (!localStorage.getItem('cinesphere:token')) return;
  document.querySelectorAll('[data-signed-in]').forEach((link) => {
    if (!link.dataset.signedIn) return link.remove();
    link.href = link.dataset.signedIn;
    if (link.textContent === 'Login') link.textContent = 'Go to the movies';
  });
}
document.addEventListener('DOMContentLoaded', () => {
  greetSignedIn();
  document.querySelectorAll('.Hammenu a').forEach((link) => link.addEventListener('click', hideHamMenu));
});

function showHamMenu() {
  document.querySelector('.Hammenu').classList.add('show');
}

function hideHamMenu() {
  document.querySelector('.Hammenu').classList.remove('show');
}
function topFunction() {
    window.scrollTo({
        top: 0,
        behavior: 'smooth'
    });
}     
