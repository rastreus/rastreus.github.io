/* dex.js — the reference to the eighty pieces: an index to look down, a filter to
   find one with, a card that says what is known of it, and a chart of the five
   distinctives. The Bestiary page (gallery.js)
   and the game's Bestiary drawer (game/web/strata-dex.js) are both made of these parts, and
   both read pieces.js, so they cannot disagree. */
(function () {
  var pieces = window.RastreusPieces;
  var five = window.RastreusDistinctives; // the matrix the game's battles strike by
  if (!pieces || !five) return;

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
    turnLeft: 'M2 0h1v1h-1zM1 1h1v1h-1zM0 2h6v1H0zM1 3h1v1H1zM2 4h1v1H2zM6 3h1v2H6zM5 5h1v1H5zM2 6h3v1H2z',
    turnRight: 'M4 0h1v1H4zM5 1h1v1H5zM1 2h6v1H1zM5 3h1v1H5zM4 4h1v1H4zM0 3h1v2H0zM1 5h1v1H1zM2 6h3v1H2z',
    prev: 'M4 1h1v1h-1zM3 2h1v1h-1zM2 3h1v1h-1zM3 4h1v1h-1zM4 5h1v1h-1z',
    next: 'M2 1h1v1h-1zM3 2h1v1h-1zM4 3h1v1h-1zM3 4h1v1h-1zM2 5h1v1h-1z',
    close: 'M1 1h1v1h-1zM5 1h1v1h-1zM2 2h1v1h-1zM4 2h1v1h-1zM3 3h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1zM1 5h1v1h-1zM5 5h1v1h-1z',
    expand: 'M4 0h3v1H4zM5 1h2v1H5zM4 2h1v1H4zM6 2h1v1H6zM0 4h1v1H0zM2 4h1v1H2zM0 5h2v1H0zM0 6h3v1H0z'
  };

  // The five distinctives as 7×7 1-bit pixel sigils: shared by Bestiary, HUD, and Canvas.
  var SIGILS = {
    Sonus: [
      '...#...',
      '.#.#.#.',
      '.#.#.#.',
      '#.#.#.#',
      '.#.#.#.',
      '.#.#.#.',
      '...#...'
    ],
    Somnus: [
      '..###..',
      '.##....',
      '##.....',
      '##.....',
      '##.....',
      '.##....',
      '..###..'
    ],
    Gravitas: [
      '..###..',
      '.......',
      '.#####.',
      '.#####.',
      '.......',
      '#######',
      '#######'
    ],
    Silentium: [
      '#######',
      '#.....#',
      '#.....#',
      '#.....#',
      '#.....#',
      '#.....#',
      '#######'
    ],
    Vigilia: [
      '.......',
      '..###..',
      '.#...#.',
      '#..#..#',
      '.#...#.',
      '..###..',
      '.......'
    ]
  };

  function sigilPath(name) {
    var rows = SIGILS[name];
    if (!rows) return '';
    var d = '';
    for (var y = 0; y < rows.length; y++) {
      var r = rows[y];
      for (var x = 0; x < r.length; x++) {
        if (r[x] === '#') d += 'M' + x + ' ' + y + 'h1v1h-1z';
      }
    }
    return d;
  }

  function sigil(name, size) {
    var d = sigilPath(name);
    var px = size || 14;
    var wrap = make('span', 'kind-sigil-wrap');
    wrap.setAttribute('aria-hidden', 'true');
    if (!d) return wrap;
    wrap.innerHTML = '<svg class="pixel-glyph kind-sigil" width="' + px + '" height="' + px +
      '" viewBox="0 0 7 7" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="' + d + '" /></svg>';
    return wrap.firstChild;
  }
  function tool(glyph, label, run) {
    var button = make('button', 'dex-tool');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.innerHTML = '<svg class="pixel-glyph" width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="' + GLYPHS[glyph] + '" /></svg>';
    if (run) button.addEventListener('click', run);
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

    function reveal(i) {
      if (shown.indexOf(i) < 0) return;
      entries[i].scrollIntoView({ block: 'nearest', behavior: 'instant' });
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
      reveal: reveal,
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

  /* ---------- The distinctives ----------
     Everything said of who strikes whom is read off the matrix, here and on the card. */
  function kindAt(name) {
    return five.kinds.findIndex(function (kind) { return kind.name === name; });
  }

  function hard(force) { // the names of those between whom a blow lands hard
    return five.kinds.filter(function (_, i) { return force(i) > 1; }).map(function (kind) { return kind.name; }).join(', ');
  }

  // A row for each that strikes, a column for each that is struck.
  function chart() {
    var el = make('section', 'dex-chart');
    var table = make('table');
    var caption = make('caption', '', 'Each row strikes each column.');
    var head = make('tr');
    head.appendChild(make('td'));
    var rows = five.kinds.map(function (kind, i) {
      var across = make('th', '', kind.name);
      across.scope = 'col';
      head.appendChild(across);
      var row = make('tr');
      var down = make('th', '', kind.name);
      down.scope = 'row';
      row.appendChild(down);
      five.matrix[i].forEach(function (times) {
        row.appendChild(make('td', times > 1 ? 'is-hard' : times < 1 ? 'is-soft' : '', '×' + times));
      });
      return row;
    });
    var top = make('thead'), body = make('tbody');
    top.appendChild(head);
    rows.forEach(function (row) { body.appendChild(row); });
    table.append(caption, top, body);

    var words = make('dl', 'dex-words');
    five.kinds.forEach(function (kind) {
      var name = make('dt');
      name.append(sigil(kind.name, 14), kind.name, ' ', make('span', '', kind.english));
      var gloss = make('dd', '', kind.gloss);
      var entry = make('div');
      entry.append(name, gloss);
      five.reasons.forEach(function (reason) {
        if (reason[0] !== kind.name) return;
        var why = make('dd', 'dex-why');
        why.append(make('span', '', 'Over ' + reason[1]), ' ' + reason[2]);
        entry.appendChild(why);
      });
      words.appendChild(entry);
    });
    el.append(make('h2', 'dex-name', 'Distinctives'), table, words);
    return {
      el: el,
      mark: function (name) { // the row and column of the creature it was opened from
        el.querySelectorAll('th').forEach(function (th) { th.classList.toggle('is-its', th.textContent === name); });
      }
    };
  }

  /* ---------- The card ----------
     `closer`, if given, is called when the picture is pressed, and `explain` when the
     distinctive is. */
  function card(closer, explain) {
    var el = make('article', 'dex-card');
    var plate = make(closer ? 'button' : 'div', 'piece-frame dex-plate');
    var img = picture(pieces[0]);
    var number = make('span', 'dex-no');
    var state = make('span', 'dex-state');
    var name = make('h2', 'dex-name');
    var text = make('p', 'dex-text');
    var facts = make('dl', 'dex-facts');
    var line = make('p', 'dex-line');
    var values = ['Layer', 'Temperament', 'Distinctive', 'Strikes hard', 'Struck hard', 'Skill', 'Base'].map(function (label) {
      var row = make('div');
      var value = make('dd');
      row.append(make('dt', '', label), value);
      facts.appendChild(row);
      return value;
    });
    var yoursRow = make('div');
    var yoursValue = make('dd');
    yoursRow.append(make('dt', '', 'Yours'), yoursValue);
    var current = 0;
    var kind = values[2];
    if (explain) {
      kind = make('button', 'dex-kind');
      kind.type = 'button';
      kind.addEventListener('click', function () { explain(pieces[current].distinctive); });
      values[2].appendChild(kind);
    }
    plate.appendChild(img);
    if (closer) {
      plate.type = 'button';
      plate.addEventListener('click', function () { closer(current); });
      var expand = make('span', 'dex-expand');
      expand.setAttribute('aria-hidden', 'true');
      expand.innerHTML = '<svg class="pixel-glyph" width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="' + GLYPHS.expand + '" /></svg>';
      plate.appendChild(expand);
    }
    var turns = make('span', 'dex-turns');
    turns.append(tool('turnLeft', 'Turn left'), tool('turnRight', 'Turn right'));
    var unmount;
    function turning(active) {
      if (unmount) unmount();
      unmount = active && StrataViews.mount(plate, pieces[current].id, turns);
    }
    line.append(number, state, turns);
    el.append(plate, line, name, text, facts);

    function moved(label, now, base) {
      var diff = now - base;
      return label + ' ' + now + (diff > 0 ? ' (+' + diff + ')' : '');
    }

    return {
      el: el,
      plate: plate,
      turning: turning,
      name: name,
      // `known`: where the player stands with it; `yours`: companion stats, in the game only
      show: function (i, known, yours) {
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
        el.dataset.distinctive = piece.distinctive.toLowerCase();
        var its = kindAt(piece.distinctive);
        kind.textContent = piece.distinctive + ', ' + five.kinds[its].english;
        kind.prepend(sigil(piece.distinctive, 14));
        values[3].textContent = hard(function (i) { return five.matrix[its][i]; });
        values[4].textContent = 'by ' + hard(function (i) { return five.matrix[i][its]; });
        values[5].textContent = piece.skill + ', ' + piece.effect;
        values[6].textContent = 'HP ' + piece.hp + ' · Attack ' + piece.attack + ' · Defence ' + piece.defence;
        if (yours) {
          var parts = [
            'Lv. ' + yours.level,
            moved('HP', yours.max_hp, piece.hp) + ' · ' +
              moved('Attack', yours.attack, piece.attack) + ' · ' +
              moved('Defence', yours.defence, piece.defence)
          ];
          if (yours.lessons > 0) parts.push(yours.lessons + '/' + yours.lessons_max + ' lessons');
          yoursValue.textContent = parts.join(' · ');
          facts.appendChild(yoursRow);
        } else if (yoursRow.parentNode) {
          yoursRow.parentNode.removeChild(yoursRow);
        }
        document.dispatchEvent(new Event('rastreus:piece')); // for blink.js
      }
    };
  }

  window.RastreusDex = { numberOf: numberOf, find: find, make: make, tool: tool, index: index, card: card, chart: chart, SIGILS: SIGILS, sigil: sigil };
})();
