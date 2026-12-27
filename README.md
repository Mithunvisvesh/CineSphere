# CineSphere

A movie website with accounts, a Premium plan and an admin who manages the movies. Plain HTML, CSS and JavaScript in the browser; Express and MySQL behind it. A student project for the UI Design and DBMS courses.

![Home page](docs/home.jpg)

| Movie page | Admin editing |
|---|---|
| ![Movie page](docs/movie.jpg) | ![Admin form](docs/admin.jpg) |

## Try it without a database

Needs [Node.js](https://nodejs.org) 22.13 or newer.

```
cd backend
npm ci
npm run demo
```

Open http://localhost:5000. The demo keeps everything in memory, with sample movies and three accounts, and forgets it all when you stop it. The logins are printed when it starts.

## Run it with MySQL

1. Install the packages: `cd backend`, then `npm ci`.
2. Create `backend/.env` with these settings. Git ignores this file; never commit it.

   | Setting | Needed? | What it is |
   |---|---|---|
   | `DB_PASSWORD` | yes | Password of the MySQL user |
   | `JWT_SECRET` | yes | A long random text that signs logins. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` makes one |
   | `DB_HOST`, `DB_USER` | no | `localhost` and `root` if left out |
   | `DB_NAME` | no | `cinesphere_db` if left out |
   | `JWT_EXPIRES_IN` | no | How long a login lasts; `2h` if left out |
   | `TRUSTED_PROXIES` | no | Only for hosting behind a proxy: how many proxies are in front, usually `1`. Without it, all visitors behind the proxy share one login limit. Do not set it when there is no proxy, or people can fake their address |
   | `PORT`, `HOST` | no | `5000` and `127.0.0.1` (this computer only) if left out |

3. Create the tables, the first accounts and the sample movies, in this order:

   ```
   node setupDB.js
   node seedAccounts.js
   node populateData.js
   ```

   `seedAccounts.js` takes the passwords from two environment variables, `ADMIN_PASSWORD` (for admin@example.com) and `CONSUMER_PASSWORD` (for free@example.com and premium@example.com). In PowerShell: `$env:ADMIN_PASSWORD = 'your choice'`.

4. Start the site with `npm start` and open http://localhost:5000.

`setupDB.js` is safe to run again, also to update a database when a new version needs another column. A database from before the `Slug` column is left untouched: choose a new `DB_NAME` for this version.

## What each person can do

| | Visitor | Free | Premium | Admin |
|---|---|---|---|---|
| Home page, register, log in | ✓ | ✓ | ✓ | ✓ |
| Browse and search movies | | ✓ | ✓ | ✓ |
| Open Premium movies | | | ✓ | ✓ |
| Watchlist, favorites, ratings | | ✓ | ✓ | |
| Add, edit and delete movies | | | | ✓ |

## Ages

The server decides which movies an account may see, from the movie's certificate: G, PG and TV-PG for everyone, PG-13 from 13, TV-14 from 14, R and TV-MA from 17. An admin can choose another age when adding or editing a movie. Without a certificate or a choice it is 17. The rows on the home page depend on age too: under 13, 13 to 19, 20 to 39, and 40 or older.

**The limit of this:** the age is the birth date someone typed when registering. It cannot be changed afterwards, but nobody checks it, and a person can register again with another date.

## What is simulated

- **Payment:** one demo button. No money is taken and no payment details are asked for.
- **Watch hours** (admin) and **friends** on the profile page: sample data.
- **Contact form:** messages are not sent anywhere.

Watchlists, favorites, ratings, usernames and profile pictures are kept in the browser, separately for each account, so they do not follow you to another device. They stay after logging out; Settings has a button that removes them. Accounts, plans and movies are in the database.

The home page shows trending titles from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.

## Tests

```
cd backend
npm test
```

The tests run the real app and its SQL on an in-memory SQLite database. They never contact MySQL or read `.env`.

## Folders

- `homepage/`: the website. `js/app.js` holds the login check and API calls that every signed-in page uses.
- `backend/`: the Express server, `schema.js` (the tables), the three setup scripts, and `standin/` (the in-memory database).

## Made by

- Mithunvisvesh
- arhat-dahiwale
- Oscar Man Shrestha
- Simplicity005
