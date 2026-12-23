/* strata-dex.js — the Bestiary: the gallery's own index and cards (dex.js, pieces.js)
   in a drawer over the game, with where the player stands with each creature.
   It only reads. Opening it, looking, and closing it send the game nothing, so the
   journey goes on from exactly where it was. */
(function () {
  var Dex = window.RastreusDex;
  var pieces = window.RastreusPieces;
  var drawer = document.getElementById('strata-dex');
  if (!Dex || !drawer || !drawer.showModal) return;

  var known = null; // the game's own bestiary, once a journey has begun
  var chosen = 0;
  var fromList = false; // whether going back from this card means the list

  var title = Dex.make('h2', 'dex-title', 'Bestiary');
  var all = Dex.make('button', 'game-btn-sm', 'All ' + pieces.length);
  all.type = 'button';
  all.addEventListener('click', showList);
  var prev = Dex.tool('prev', 'Previous creature', function () { leaf(-1); });
  var next = Dex.tool('next', 'Next creature', function () { leaf(1); });
  var close = Dex.tool('close', 'Close the Bestiary', function () { drawer.close(); });
  close.classList.add('dex-close');
  var bar = Dex.make('div', 'dex-bar');
  bar.append(title, all, prev, next, close);

  var tally = Dex.make('p', 'dex-tally');
  var find = Dex.make('div', 'dex-find');
  var filter = Dex.make('input', 'dex-filter');
  filter.type = 'search';
  filter.placeholder = 'Name or number';
  filter.autocomplete = 'off';
  filter.spellcheck = false;
  filter.enterKeyHint = 'search';
  filter.setAttribute('aria-label', 'Find a creature by name or number');
  var count = Dex.make('span', 'dex-count');
  count.setAttribute('role', 'status');
  find.append(filter, count);
  var grid = Dex.make('ul', 'dex-index');
  grid.setAttribute('role', 'list');
  var none = Dex.make('p', 'dex-none', 'No piece by that name or number.');
  var list = Dex.make('div', 'dex-list');
  list.append(tally, find, grid, none);

  var card = Dex.card();
  card.name.setAttribute('aria-live', 'polite');
  var body = Dex.make('div', 'dex-body');
  body.append(list, card.el);
  drawer.append(bar, body);

  // The pictures are wanted only once it is opened.
  var index = null;
  function fill() {
    if (index) return;
    index = Dex.index({ list: grid, filter: filter, count: count, none: none }, function (i) {
      fromList = true;
      showCard(i);
    });
    index.entries.forEach(function (entry) {
      entry.querySelector('.dex-no').append(Dex.make('span', 'dex-mark'), Dex.make('span', 'sr-only'));
    });
  }

  // The game's cast is the first sixty-four. The pieces after them can be looked up
  // here, but not met.
  function standing(i) {
    if (!known) return '';
    if (!known[i]) return 'Only in the gallery';
    return known[i].befriended ? 'Befriended' : known[i].seen ? 'Seen' : 'Not yet seen';
  }

  function showSides(isCard) {
    list.hidden = title.hidden = isCard;
    card.el.hidden = all.hidden = prev.hidden = next.hidden = !isCard;
  }

  function showCard(i) {
    chosen = i;
    card.show(i, standing(i));
    index.mark(i);
    showSides(true);
    body.scrollTop = 0;
    if (!drawer.contains(document.activeElement) || !document.activeElement.offsetParent) all.focus();
  }

  function showList() {
    showSides(false);
    index.focus(chosen);
  }

  function leaf(d) {
    showCard(index.beside(chosen, d));
  }

  function changed() {
    document.dispatchEvent(new Event('strata:dexchange'));
  }

  // With a creature in front of the player, its card is the first thing wanted.
  function facing(view) {
    var slug = view.battle ? view.battle.enemy_slug : view.dialogue && view.dialogue.speaker_slug;
    return pieces.findIndex(function (p) { return p.id === slug; });
  }

  function open(view) {
    if (drawer.open || !view) return;
    fill();
    known = view.mode === 'title' ? null : view.bestiary;
    index.entries.forEach(function (entry, i) {
      var says = known && known[i] && known[i].seen ? standing(i) : '';
      entry.querySelector('.dex-mark').className = 'dex-mark' + (says ? ' is-' + says.toLowerCase() : '');
      entry.querySelector('.sr-only').textContent = says;
    });
    tally.hidden = !known;
    tally.textContent = 'Seen ' + view.seen_count + '/' + view.bestiary.length + ' · Befriended ' + view.befriend_count + '/' + view.bestiary.length;
    var i = facing(view);
    drawer.showModal();
    fromList = i < 0;
    if (i >= 0) showCard(i);
    else showList();
    changed();
  }

  // One step out: from a card to the list it was chosen from, or to the game.
  function back() {
    if (!card.el.hidden && fromList) showList();
    else drawer.close();
  }

  drawer.addEventListener('close', changed);
  drawer.addEventListener('click', function (e) { // beside the drawer
    if (e.target === drawer) drawer.close();
  });
  drawer.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') {
      e.preventDefault(); // the browser would close it from a card too
      back();
    } else if (!card.el.hidden && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      leaf(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  window.StrataDex = {
    el: drawer,
    body: body,
    isOpen: function () { return drawer.open; },
    open: open,
    close: function () { drawer.close(); },
    back: back,
    // Where a controller's focus belongs
    favourite: function () { return card.el.hidden ? grid.querySelector('[tabindex="0"]') : all; }
  };
})();
