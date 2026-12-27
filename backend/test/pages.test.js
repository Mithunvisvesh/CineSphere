// Checks the pages themselves: links and files that do not exist, and pages that
// forgot the login check.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const homepage = path.join(__dirname, '../../homepage');
const pages = fs.readdirSync(homepage, { recursive: true })
  .map((file) => file.replaceAll('\\', '/'))
  .filter((file) => file.endsWith('.html'));
const read = (file) => fs.readFileSync(path.join(homepage, file), 'utf8');

test('every local link, picture and script exists, with its #anchor', () => {
  assert.ok(pages.length > 10);
  for (const page of pages) {
    const base = new URL(encodeURI(page), 'http://site/');
    const html = read(page);
    const addresses = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]);
    const scripts = (html.match(/data-scripts="([^"]*)"/)?.[1] || '').split(' ').filter(Boolean).map((script) => `/${script}`);
    for (const address of [...addresses, ...scripts]) {
      const target = new URL(address, base);
      if (target.host !== 'site' || address === '#') continue;
      const file = decodeURIComponent(target.pathname).slice(1);
      assert.ok(fs.existsSync(path.join(homepage, file)), `${page} → ${address}`);
      if (target.hash && file.endsWith('.html')) {
        assert.match(read(file), new RegExp(`id\\s*=\\s*"${target.hash.slice(1)}"`), `${page} → ${address}`);
      }
    }
  }
});

test('every page asks the server who is logged in, except the public ones', () => {
  const open = pages.filter((page) => !/js\/app\.js" data-page="(member|consumer|admin)"/.test(read(page)));
  assert.deepEqual(open.sort(), ['index.html', 'login.html', 'register.html']);
});

test('the built-in posters stay hidden until the server says who may see which', () => {
  const html = read('main.html');
  for (const part of ['carousel', 'category', 'banner']) assert.match(html, new RegExp(`<div class="${part}" hidden>`));
  assert.match(read('css/header.css'), /\[hidden\] \{ display: none !important; \}/);
});

test('no page keeps a made-up user or a password', () => {
  const scripts = fs.readdirSync(homepage, { recursive: true }).filter((file) => file.endsWith('.js'));
  for (const file of scripts) {
    assert.doesNotMatch(read(file), /admin123|predefinedUsers|password:\s*['"]|getItem\(['"]user['"]\)/, file);
  }
});

// Runs homepage scripts without a browser, with just enough of one faked.
function browser({ page = 'member', store = {}, answer }) {
  const visited = [];
  const localStorage = {
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, value) => { store[key] = String(value); },
    removeItem: (key) => { delete store[key]; }
  };
  const document = {
    currentScript: { src: 'http://site/js/app.js', dataset: page ? { page, scripts: '' } : {} },
    readyState: 'complete',
    documentElement: { style: {} },
    body: {},
    addEventListener() {},
    querySelectorAll: () => []
  };
  const location = { replace: (address) => visited.push(address), assign: (address) => visited.push(address) };
  const context = vm.createContext({
    document, localStorage, location, URL, visited, console,
    fetch: async () => ({ ok: answer.status === 200, status: answer.status, json: async () => answer.body })
  });
  context.window = context;
  context.addEventListener = () => {};
  const load = (file) => vm.runInContext(read(file), context);
  load('js/app.js');
  return { visited, store, document, load, run: (code) => vm.runInContext(code, context), settle: () => new Promise((resolve) => { setTimeout(resolve, 20); }) };
}
const FREE = { role: 'consumer', email: 'a@example.com', isPremium: false, age: 25 };

test('the login check: no token, an expired one, and the wrong role', async () => {
  const visitor = browser({ store: { user: '{"role":"Admin","password":"x"}' } });
  assert.deepEqual(visitor.visited, ['http://site/login.html']);
  assert.deepEqual(visitor.store, {}, 'the old saved user, with its password, is removed');

  const expired = browser({ store: { 'cinesphere:token': 't' }, answer: { status: 401, body: { error: 'x' } } });
  await expired.settle();
  assert.deepEqual([expired.visited, expired.store], [['http://site/login.html'], {}]);
  assert.equal(expired.document.documentElement.style.visibility, 'hidden');

  const notAdmin = browser({ page: 'admin', store: { 'cinesphere:token': 't' }, answer: { status: 200, body: FREE } });
  await notAdmin.settle();
  assert.deepEqual(notAdmin.visited, ['http://site/main.html']);

  const member = browser({ store: { 'cinesphere:token': 't' }, answer: { status: 200, body: FREE } });
  await member.settle();
  assert.deepEqual([member.visited, member.run('CineSphere.user.role'), member.document.documentElement.style.visibility], [[], 'FreemiumUser', '']);
});

test('each account has its own watchlist and ratings, and typed text is escaped', async () => {
  const page = browser({ store: { 'cinesphere:token': 't' }, answer: { status: 200, body: FREE } });
  await page.settle();
  page.load('js/movies.js');
  page.run("Movies.setWatchlist(['frozen']); Movies.setRating('frozen', 4)");
  assert.equal(page.run("Movies.watchlist().join() + Movies.ratings().frozen.stars"), 'frozen4');
  page.run("CineSphere.user = { ...CineSphere.user, email: 'b@example.com' }");
  assert.equal(page.run('Movies.watchlist().length + Object.keys(Movies.ratings()).length'), 0);
  assert.equal(page.run(`CineSphere.escapeHtml('<img src="x" onerror=\\'y\\'>&')`), '&lt;img src=&quot;x&quot; onerror=&#39;y&#39;&gt;&amp;');
});

test('home-page rows: by title, by genre and by age', () => {
  const page = browser({ page: null });
  page.load('js/movies.js');
  const shelf = (Slug, Genre, isBuiltIn = false) => page.run(`Movies.fromServer(${JSON.stringify({ Slug, Genre, isBuiltIn })}).shelf`);
  assert.equal(shelf('frozen', 'Animation, Adventure', true), 'Disney');
  assert.equal(shelf('frozen', 'Horror'), 'Horror', 'renamed by an admin');
  assert.equal(shelf('new', 'horror, Action'), 'Horror');
  assert.equal(shelf('new', 'Comedy, Anime'), 'Anime');
  assert.equal(shelf('new', 'Romance'), 'Featured');
  const rows = (user) => page.run(`Movies.visibleShelves(${JSON.stringify(user)}).join()`);
  assert.deepEqual([12, 13, 19, 20, 39, 40].map((age) => rows({ role: 'FreemiumUser', age })), [
    'Disney,Anime', 'Anime,Action,Featured', 'Anime,Action,Featured',
    'Action,Horror,Featured', 'Action,Horror,Featured', 'Sitcom,Documentary,Featured'
  ]);
  assert.equal(rows({ role: 'Admin' }).split(',').length, 7);

  const who = (row, age) => page.run(`Movies.whoSees('${row}', ${age})`);
  assert.match(who('Disney', 17), /^Nobody will see it/);
  assert.match(who('Horror', 17), /ages 20 to 39/);
  assert.match(who('Disney', 0), /ages up to 12/);
  assert.match(who('Anime', 17), /ages 17 to 19/);
  assert.match(who('Featured', 14), /ages 14 and over/);

  const slugs = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/movies.json'), 'utf8')).movies.map((movie) => movie.id);
  assert.deepEqual(slugs.filter((slug) => shelf(slug, 'Horror', true) === 'Horror').length, 5, 'every built-in title has its own row');
});

test('every onclick in the pages calls a function that exists', () => {
  for (const page of pages) {
    const html = read(page);
    const folder = path.posix.dirname(page);
    const own = [...html.matchAll(/<script\s+src\s*=\s*"([^":]+)"/g)].map((match) => path.posix.join(folder, match[1]));
    const loaded = (html.match(/data-scripts="([^"]*)"/)?.[1] || '').split(' ').filter(Boolean).map(decodeURIComponent);
    const code = [...own, ...loaded].map(read).join('\n');
    for (const [, name] of (html + code).matchAll(/\bon(?:click|submit|change)\s*=\s*["']\s*(\w+)\(/g)) {
      assert.match(code, new RegExp(`function ${name}\\b`), `${page}: ${name}()`);
    }
  }
});
