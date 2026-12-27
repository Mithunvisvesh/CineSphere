// js/app.js
// Shared by every page that talks to the back end: API calls, the login check,
// and the things remembered in this browser for each account.
//
// A signed-in page loads it in <head> and names its own scripts there:
//   <script src="js/app.js" data-page="member" data-scripts="js/movies.js mainScript.js"></script>
// data-page: member (anyone logged in), consumer, or admin. Those scripts start
// only after the server has said who is logged in, as CineSphere.user.
const CineSphere = (() => {
  const script = document.currentScript;
  const root = new URL('../', script.src);
  const TOKEN = 'cinesphere:token';
  const DEFAULT_PICTURE = 'https://i.pinimg.com/736x/65/74/9e/65749e1d2b9201b7a299b4370b3d01ca.jpg';
  const NO_POSTER = 'Logo/no-poster.svg';

  // Older versions kept the whole user here, with the password in plain text
  ['user', 'moviesData', 'moviesDataOriginal', 'moviesByGenre', 'genresToShow', 'selectedMovie', 'favorites']
    .forEach((key) => localStorage.removeItem(key));

  // An address inside the site, from any page; other web addresses stay as they are
  const url = (path) => new URL(path, root).href;
  const go = (path) => window.location.assign(url(path));

  const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (character) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));

  const posterUrl = (path) => url(path || NO_POSTER);

  // A picture that does not load is replaced once, instead of showing a broken icon
  document.addEventListener('error', (event) => {
    const image = event.target;
    if (image.tagName !== 'IMG' || image.dataset.replaced) return;
    image.dataset.replaced = 'yes';
    image.src = url(image.dataset.fallback || NO_POSTER);
  }, true);

  // Calls the back end. Resolves to its answer; otherwise throws an Error whose
  // message can be shown to the user (with .status and .code from the server).
  async function api(path, { method = 'GET', body } = {}) {
    const token = localStorage.getItem(TOKEN);
    let response;
    try {
      response = await fetch(`/api/${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch {
      throw new Error('The CineSphere server cannot be reached. Check that it is running, then try again.');
    }
    const answer = await response.json().catch(() => null);
    if (response.ok && answer) return answer;

    const error = new Error(answer?.error || 'The CineSphere server did not answer properly. Please try again.');
    error.status = response.status;
    error.code = answer?.code;
    if (response.status === 401 && token && script.dataset.page) logout(); // the login ran out
    throw error;
  }

  // What this browser remembers for one account (name, picture, watchlist, ratings).
  // The server does not store these.
  const accountKey = (email) => `cinesphere:account:${email}`;
  function readAccount(email) {
    try {
      return JSON.parse(localStorage.getItem(accountKey(email))) || {};
    } catch {
      return {};
    }
  }
  // Returns false if the browser has no room left
  function saveFor(email, changes) {
    try {
      localStorage.setItem(accountKey(email), JSON.stringify({ ...readAccount(email), ...changes }));
      return true;
    } catch {
      return false;
    }
  }
  const saved = (name, otherwise) => readAccount(CineSphere.user.email)[name] ?? otherwise;
  const save = (name, value) => saveFor(CineSphere.user.email, { [name]: value });

  function toUser(account) {
    const mine = readAccount(account.email);
    return {
      ...account,
      username: mine.username || account.name || account.email.split('@')[0],
      profileImage: mine.profileImage || DEFAULT_PICTURE,
      role: account.role === 'admin' ? 'Admin' : account.isPremium ? 'PremiumUser' : 'FreemiumUser'
    };
  }
  const roleName = (role) => role.replace(/([a-z])([A-Z])/g, '$1 $2');

  const setToken = (token) => localStorage.setItem(TOKEN, token);

  function logout() {
    localStorage.removeItem(TOKEN);
    window.location.replace(url('login.html'));
  }

  const forgetAccount = () => localStorage.removeItem(accountKey(CineSphere.user.email));

  // The header every signed-in page shares. data-search on the script adds the
  // search box; js/movies.js makes it work.
  function showHeader(user) {
    const isAdmin = user.role === 'Admin';
    const pages = [
      ['Movies', 'main.html', 'Logo/movies.svg', true],
      ['Watchlist', 'watchlist/watchList.html', 'Logo/bookmark.png', !isAdmin],
      ['Your ratings', 'yourrating.html', 'Logo/star.png', !isAdmin],
      ['Watch hours', 'watch%20hours/index.html', 'Logo/clock.png', isAdmin]
    ].filter((page) => page[3]);
    const personal = [
      ['My profile', 'userprofile/userprofile.html', 'Logo/user.png'],
      ['Settings', 'profile/index.html', 'Logo/settings.png']
    ];
    const link = ([name, path, icon], withIcon) => `
      <a href="${url(path)}" ${window.location.pathname === new URL(url(path)).pathname ? 'aria-current="page"' : ''}>
        ${withIcon ? `<img src="${url(icon)}" alt="">` : ''}${name}</a>`;

    const header = document.createElement('div');
    header.className = 'cs-header';
    header.setAttribute('role', 'banner');
    header.innerHTML = `
      <a class="cs-logo" href="${url('main.html')}"><img src="${url('Logo/cinesphere-high-resolution-logo-transparent_updated.png')}" alt="CineSphere: all movies"></a>
      <nav class="cs-nav" aria-label="Main">${pages.map((page) => link(page, false)).join('')}</nav>
      ${script.dataset.search ? `
      <div class="cs-search">
        <input id="siteSearch" type="search" placeholder="Search movies or genres" aria-label="Search movies or genres" autocomplete="off">
        <ul id="searchDropdown" class="cs-results" hidden></ul>
      </div>` : ''}
      <div class="cs-account">
        <button type="button" aria-label="Your account" aria-expanded="false" aria-controls="cs-menu"><img src="${escapeHtml(user.profileImage)}" data-fallback="Logo/user.png" alt=""></button>
        <div class="cs-menu" id="cs-menu" hidden>
          <p>${escapeHtml(user.username)}<span>${roleName(user.role)}</span></p>
          ${[...pages, ...personal].map((page) => link(page, true)).join('')}
          <a href="${url('login.html')}" data-logout><img src="${url('Logo/log-out.png')}" alt="">Log out</a>
        </div>
      </div>`;
    document.body.prepend(header);

    const button = header.querySelector('.cs-account > button');
    const menu = header.querySelector('.cs-menu');
    const show = (isOpen) => {
      menu.hidden = !isOpen;
      button.setAttribute('aria-expanded', String(isOpen));
    };
    button.addEventListener('click', () => show(menu.hidden));
    document.addEventListener('click', (event) => { if (!event.target.closest('.cs-account')) show(false); });
    header.addEventListener('focusout', (event) => {
      if (event.relatedTarget && !event.relatedTarget.closest('.cs-account')) show(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !menu.hidden) { show(false); button.focus(); }
    });
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-logout]')) {
      event.preventDefault();
      logout();
    }
  });

  const loadScript = (path) => new Promise((resolve, reject) => {
    const element = document.createElement('script');
    element.src = url(path);
    element.onload = resolve;
    element.onerror = () => reject(new Error('A part of this page could not be loaded. Please reload.'));
    document.body.append(element);
  });

  const pageReady = new Promise((resolve) => {
    if (document.readyState !== 'loading') resolve();
    else document.addEventListener('DOMContentLoaded', resolve);
  });

  function showProblem(message) {
    document.body.innerHTML = `
      <main style="max-width:32rem;margin:20vh auto;padding:0 1.5rem;text-align:center;font-family:sans-serif">
        <h1 style="font-size:1.5rem">CineSphere is not available</h1>
        <p role="alert" style="margin:1rem 0 1.5rem">${escapeHtml(message)}</p>
        <button type="button" onclick="location.reload()" style="padding:.6rem 1.4rem;border:0;border-radius:6px;background:#D84040;color:#fff;cursor:pointer">Try again</button>
      </main>`;
  }

  // The one login check: no token, an expired token or the wrong role never sees the page.
  async function openPage() {
    if (!localStorage.getItem(TOKEN)) return logout();
    document.documentElement.style.visibility = 'hidden';
    // Coming back with the Back button after logging out must not show the old page
    window.addEventListener('pageshow', (event) => { if (event.persisted) window.location.reload(); });
    // Logging out, or in as someone else, in another tab
    window.addEventListener('storage', (event) => {
      if (event.key === null || (event.key === TOKEN && !event.newValue)) logout();
      else if (event.key === TOKEN) window.location.reload();
    });
    try {
      const account = await api('session');
      const needed = script.dataset.page;
      if (needed !== 'member' && needed !== account.role) return window.location.replace(url('main.html'));
      CineSphere.user = toUser(account);
      await pageReady;
      showHeader(CineSphere.user);
      for (const path of (script.dataset.scripts || '').split(' ').filter(Boolean)) await loadScript(path);
    } catch (error) {
      if (error.status === 401) return; // logout() is already leaving the page
      await pageReady;
      showProblem(error.message);
    }
    document.documentElement.style.visibility = '';
  }

  if (script.dataset.page) openPage();

  return { api, url, go, escapeHtml, posterUrl, saved, save, saveFor, forgetAccount, setToken, logout, roleName, defaultPicture: DEFAULT_PICTURE, user: null };
})();
