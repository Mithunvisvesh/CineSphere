// userprofile.js
// The profile page. Loaded by js/app.js once the user is known.
const user = CineSphere.user;
const { escapeHtml } = CineSphere;
const isAdmin = user.role === 'Admin';
const element = (id) => document.getElementById(id);

element('mainpic').src = user.profileImage;
element('userName1').textContent = user.username;
element('userStatus').textContent = isAdmin ? 'Admin' : user.isPremium ? '★ Premium member' : 'Free member';
element('upgradeLink').hidden = user.role !== 'FreemiumUser';

// Admins manage movies; they have no watchlist or ratings of their own
document.querySelectorAll('.consumer-only').forEach((part) => { part.hidden = isAdmin; });
document.querySelectorAll('.admin-only').forEach((part) => { part.hidden = !isAdmin; });

const facts = [['Username', user.username], ['Email', user.email], ['Account type', CineSphere.roleName(user.role)]];
if (!isAdmin) facts.push(['Age', user.age]);
element('accountInfo').innerHTML = facts.map(([name, value]) => `<dt>${name}</dt><dd>${escapeHtml(value)}</dd>`).join('');

const say = (text) => { element('message').textContent = text; };

Movies.loadAll().then((movies) => {
  const count = (slugs) => movies.filter((movie) => slugs.includes(movie.id)).length; // skips deleted titles
  const show = (selector, number) => { document.querySelector(selector).textContent = number; };
  show('.count-movies', movies.length);
  show('.count-ratings', count(Object.keys(Movies.ratings())));
  show('.count-watchlist', count(Movies.watchlist()));
  show('.count-favorites', count(Movies.favorites()));
}, (error) => say(error.message));

// Shares the public home page; this page is only visible to its owner
element('shareBtn').addEventListener('click', async () => {
  const link = CineSphere.url('index.html');
  try {
    if (navigator.share) return await navigator.share({ title: 'CineSphere', url: link });
    await navigator.clipboard.writeText(link);
    say('Link copied!');
  } catch (error) {
    if (error.name !== 'AbortError') say(`Copy this link: ${link}`);
  }
});

// Theme
const darkDevice = window.matchMedia('(prefers-color-scheme: dark)');
const themeSelect = element('theme');
themeSelect.value = CineSphere.saved('theme', 'light');
function applyTheme() {
  document.body.classList.toggle('dark-mode', themeSelect.value === 'dark' || (themeSelect.value === 'system' && darkDevice.matches));
}
themeSelect.addEventListener('change', () => { CineSphere.save('theme', themeSelect.value); applyTheme(); });
darkDevice.addEventListener('change', applyTheme);
applyTheme();

// Friends are sample data
const friends = [
  { name: 'Alex', avatar: 'https://i.pinimg.com/736x/8d/95/03/8d9503a77e4c21ebf0ced6c252819a0e.jpg', status: 'Online', lastCheckin: '2 hours ago' },
  { name: 'Jamie', avatar: 'https://i.pinimg.com/736x/94/3e/46/943e468e2193f42206c4640dfec13ea4.jpg', status: 'Offline', lastCheckin: 'Yesterday' },
  { name: 'Taylor', avatar: 'https://i.pinimg.com/736x/7c/8e/0e/7c8e0ec99c6bc344276d5d118d3da300.jpg', status: 'Online', lastCheckin: 'Just now' }
];
for (const friend of friends) {
  const button = document.createElement('button');
  button.type = 'button';
  button.innerHTML = `<img src="${friend.avatar}" data-fallback="Logo/user.png" alt="">${friend.name}`;
  button.addEventListener('click', () => Movies.openDialog(friend.name, `
    <p>Status: ${friend.status}</p>
    <p>Last check-in: ${friend.lastCheckin}</p>
    <p>This is a sample person.</p>`));
  document.querySelector('.friends').append(button);
}
