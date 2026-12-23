/* dex.js — the reference to the seventy-two pieces: an index to look down, a filter to
   find one with, and a card that says what is known of it. The gallery (gallery.js)
   and the game's Bestiary (game/web/strata-dex.js) are both made of these parts, and
   both read pieces.js, so they cannot disagree. */
(function () {
  var pieces = window.RastreusPieces;
  if (!pieces) return;

  function numberOf(i) {
    return String(i + 1).padStart(3, '0');
  }

  // Which pieces a query finds, in order. Each word must be part of the name, or the
  // start of the number, with its zeros (01 finds 010) or without (1 finds 10).
  function find(query) {
    var words = String(query || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
    return pieces.map(function (_, i) { return i; }).filter(function (i) {
      var name = pieces[i].name.toLowerCase();
      return words.every(function (word) {
        return name.indexOf(word) >= 0 || numberOf(i).indexOf(word) === 0 || String(i + 1).indexOf(word) === 0;
      });
    });
  }

  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function picture(piece) {
    var img = make('img', 'piece-art');
    img.width = img.height = 128;
    img.alt = '';
    img.src = piece.art;
    return img;
  }

  // The site's own 7×7 glyphs, as in the lightbox
  var GLYPHS = {
    prev: 'M4 1h1v1h-1zM3 2h1v1h-1zM2 3h1v1h-1zM3 4h1v1h-1zM4 5h1v1h-1z',
    next: 'M2 1h1v1h-1zM3 2h1v1h-1zM4 3h1v1h-1zM3 4h1v1h-1zM2 5h1v1h-1z',
    close: 'M1 1h1v1h-1zM5 1h1v1h-1zM2 2h1v1h-1zM4 2h1v1h-1zM3 3h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1zM1 5h1v1h-1zM5 5h1v1h-1z'
  };
  function tool(glyph, label, run) {
    var button = make('button', 'dex-tool');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.innerHTML = '<svg class="pixel-glyph" width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="' + GLYPHS[glyph] + '" /></svg>';
    button.addEventListener('click', run);
    return button;
  }

  /* ---------- The index ----------
     `parts` are the list, the filter, the count, and the line for when nothing is
     found; `open` is told which piece was chosen. One stop for the Tab key: inside
     it the arrows move. A list with nothing in it is filled here. The gallery's comes
     written in the page, as links that work without scripts. */
  function index(parts, open) {
    var shown = find('');
    var at = 0; // where Tab enters the list

    if (!parts.list.children.length) {
      pieces.forEach(function (piece, i) {
        var entry = make('button', 'dex-entry');
        entry.type = 'button';
        var frame = make('span', 'piece-frame');
        var img = picture(piece);
        img.loading = 'lazy';
        frame.appendChild(img);
        entry.append(make('span', 'dex-no', numberOf(i)), frame, make('span', 'piece-name', piece.name));
        parts.list.appendChild(make('li')).appendChild(entry);
      });
    }
    var entries = Array.prototype.slice.call(parts.list.querySelectorAll('.dex-entry'));

    function enterAt(i) {
      entries[at].tabIndex = -1;
      at = i;
      entries[at].tabIndex = 0;
    }

    function apply() {
      shown = find(parts.filter.value);
      entries.forEach(function (entry, i) { entry.parentNode.hidden = shown.indexOf(i) < 0; });
      parts.count.textContent = shown.length < pieces.length ? shown.length + ' of ' + pieces.length : '';
      parts.none.hidden = shown.length > 0;
      if (shown.length && shown.indexOf(at) < 0) enterAt(shown[0]);
    }

    function focus(i) {
      if (shown.indexOf(i) < 0) clear();
      enterAt(i);
      entries[i].focus();
    }

    function clear() {
      parts.filter.value = '';
      apply();
    }

    function across() { // how many stand in a row now
      var top = entries[shown[0]].offsetTop;
      var n = shown.findIndex(function (i) { return entries[i].offsetTop > top; });
      return n < 0 ? shown.length : n;
    }

    entries.forEach(function (entry, i) {
      entry.tabIndex = i ? -1 : 0;
      entry.addEventListener('focus', function () { enterAt(i); });
      entry.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab, download
        e.preventDefault();
        open(i);
      });
    });

    parts.list.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // A letter or number typed over the list belongs in the filter
      if (/^[a-z0-9]$/i.test(e.key)) return parts.filter.focus();
      var row = across();
      var here = shown.indexOf(at);
      var to = { ArrowLeft: here - 1, ArrowRight: here + 1, ArrowUp: here - row, ArrowDown: here + row, Home: 0, End: shown.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      if (to < 0 && e.key === 'ArrowUp') parts.filter.focus();
      // Down from above a short last row goes to its end
      else if (to >= shown.length && Math.floor(here / row) < Math.floor((shown.length - 1) / row)) focus(shown[shown.length - 1]);
      else if (shown[to] !== undefined) focus(shown[to]);
    });

    parts.filter.addEventListener('input', apply);
    parts.filter.addEventListener('keydown', function (e) {
      if (!shown.length || e.isComposing) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        focus(shown[0]);
      } else if (e.key === 'Enter' && parts.filter.value) {
        e.preventDefault();
        open(shown[0]);
      }
    });
    apply(); // a browser may bring back what was typed

    return {
      entries: entries,
      focus: focus,
      clear: clear,
      mark: function (i) { // the piece whose card is open; -1, none
        entries.forEach(function (entry, n) {
          if (n === i) entry.setAttribute('aria-current', 'true');
          else entry.removeAttribute('aria-current');
        });
        if (shown.indexOf(i) >= 0) enterAt(i);
      },
      // The next piece in what the filter found, or in all if this one is not there
      beside: function (i, d) {
        var ring = shown.indexOf(i) >= 0 ? shown : find('');
        return ring[(ring.indexOf(i) + d + ring.length) % ring.length];
      }
    };
  }

  /* ---------- The card ----------
     `closer`, if given, is called when the picture is pressed. */
  function card(closer) {
    var el = make('article', 'dex-card');
    var plate = make(closer ? 'button' : 'div', 'piece-frame dex-plate');
    var img = picture(pieces[0]);
    var number = make('span', 'dex-no');
    var state = make('span', 'dex-state');
    var name = make('h2', 'dex-name');
    var text = make('p', 'dex-text');
    var facts = make('dl', 'dex-facts');
    var line = make('p', 'dex-line');
    var values = ['Layer', 'Temperament', 'Skill', 'Base'].map(function (label) {
      var row = make('div');
      var value = make('dd');
      row.append(make('dt', '', label), value);
      facts.appendChild(row);
      return value;
    });
    var current = 0;
    plate.appendChild(img);
    if (closer) {
      plate.type = 'button';
      plate.addEventListener('click', function () { closer(current); });
    }
    line.append(number, state);
    el.append(plate, line, name, text, facts);

    return {
      el: el,
      plate: plate,
      name: name,
      // `known`: where the player stands with it, in the game only
      show: function (i, known) {
        var piece = pieces[i];
        current = i;
        img.src = piece.art;
        if (closer) plate.setAttribute('aria-label', 'Look closer at ' + piece.name);
        number.textContent = numberOf(i);
        state.textContent = known || '';
        state.classList.toggle('is-befriended', known === 'Befriended');
        name.textContent = piece.name;
        text.textContent = piece.description.charAt(0).toUpperCase() + piece.description.slice(1) + '.';
        values[0].textContent = piece.layer;
        values[1].textContent = piece.temperament;
        values[2].textContent = piece.skill + ', ' + piece.effect;
        values[3].textContent = 'HP ' + piece.hp + ' · Attack ' + piece.attack + ' · Defence ' + piece.defence;
        document.dispatchEvent(new Event('rastreus:piece')); // for blink.js
      }
    };
  }

  window.RastreusDex = { numberOf: numberOf, find: find, make: make, tool: tool, index: index, card: card };
})();
