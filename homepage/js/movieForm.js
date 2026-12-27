// js/movieForm.js
// The admin's add, edit and delete pop-ups. Only fields the database holds.
const MovieForm = (() => {
  const { api, escapeHtml } = CineSphere;

  // movie: the values to start with (names as in the database). save(values) sends them.
  function open(title, movie, save) {
    const value = (name) => escapeHtml(movie[name] || '');
    const dialog = Movies.openDialog(title, `
      <form>
        <label>Title${movie.isBuiltIn ? '<small>Another name makes it another movie: its trailer, synopsis, director, reviews, rating and certificate are no longer shown.</small>' : ''}<input name="Movie_Name" value="${value('Movie_Name')}" maxlength="255" required></label>
        <label>Genres<small>Separated by commas. A movie you add goes in the home-page row named here, such as Action.</small>
          <input name="genre" value="${value('Genre')}" maxlength="50" required></label>
        <label>Description<textarea name="Details" rows="4" maxlength="5000" required>${value('Details')}</textarea></label>
        <label>Actors<small>Separated by commas</small>
          <input name="actors" value="${escapeHtml((movie.actors || []).map((actor) => actor.Actor_Name).join(', '))}"></label>
        <label>Streaming on<small>Separated by commas, such as Netflix, Disney+</small>
          <input name="OTTs" value="${value('OTTs')}" maxlength="255"></label>
        <label>Tickets at<small>Separated by commas, such as BookMyShow, PVR Cinemas</small>
          <input name="Booking_Platform" value="${value('Booking_Platform')}" maxlength="255"></label>
        <label>Poster<small>A web address (https://…) or an image in the site, such as posters/poster1.png. May be empty.</small>
          <input name="Poster_URL" value="${value('Poster_URL')}" maxlength="500"></label>
        <label>Who may watch it
          <select name="Min_Age">
            ${[[0, 'Everyone'], [13, '13 and over'], [14, '14 and over'], [17, '17 and over']].map(([age, name]) => `<option value="${age}" ${age === (movie.minimumAge ?? 17) ? 'selected' : ''}>${name}</option>`).join('')}
          </select>
          <small id="whoSees" role="status"></small></label>
        <label class="check"><input type="checkbox" name="isPremium" ${movie.isPremium ? 'checked' : ''}> Premium only</label>
        <p class="cs-error" role="alert"></p>
        <div class="cs-actions">
          <button type="button" class="quiet" data-close>Cancel</button>
          <button type="submit">Save</button>
        </div>
      </form>`, 'wide');
    const form = dialog.querySelector('form');
    // A built-in title keeps its row until it gets another name (compared like the server does)
    const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    // Until the admin chooses an age, the certificate decides, or 17 without one
    let hasChosen = (movie.Min_Age ?? null) !== null;
    form.elements.Min_Age.addEventListener('change', () => { hasChosen = true; });
    const showWhoSees = () => {
      const { Movie_Name, genre, Min_Age } = form.elements;
      const isBuiltIn = movie.isBuiltIn && plain(Movie_Name.value) === plain(movie.Movie_Name);
      if (!hasChosen) Min_Age.value = isBuiltIn ? movie.minimumAge : 17;
      const shelf = Movies.shelfOf({ Slug: movie.Slug, Genre: genre.value, isBuiltIn });
      form.querySelector('#whoSees').textContent = Movies.whoSees(shelf, Number(Min_Age.value));
    };
    form.addEventListener('input', showWhoSees);
    form.addEventListener('change', showWhoSees);
    showWhoSees();
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.target));
      Movies.runIn(dialog, () => save({
        ...values,
        Min_Age: hasChosen ? Number(values.Min_Age) : null,
        isPremium: event.target.elements.isPremium.checked,
        actors: values.actors.split(',')
      }));
    });
  }

  const add = (shelf, done) => open(shelf === Movies.FEATURED ? 'Add a movie' : `Add to ${shelf}`,
    { Genre: shelf === Movies.FEATURED ? '' : shelf },
    async (values) => { await api('admin/movies', { method: 'POST', body: values }); await done(); });

  const edit = (movie, done) => open(`Edit: ${movie.Movie_Name}`, movie,
    async (values) => { await api(`admin/movies/${movie.Movie_ID}`, { method: 'PUT', body: values }); await done(); });

  function remove(movie, done) {
    const dialog = Movies.openDialog(`Delete "${movie.title}"?`, `
      <p>It is removed for everyone. This cannot be undone.</p>
      <p class="cs-error" role="alert"></p>
      <div class="cs-actions">
        <button type="button" class="quiet" data-close>Keep it</button>
        <button type="button" id="confirmDelete">Delete</button>
      </div>`);
    dialog.querySelector('#confirmDelete').onclick = () => Movies.runIn(dialog, async () => {
      await api(`admin/movies/${movie.movieId}`, { method: 'DELETE' });
      await done();
    });
  }

  return { add, edit, remove };
})();
