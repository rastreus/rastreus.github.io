/* rastreus.com — shared footer year and three-way color-scheme control, and the
   one check for a browser whose agent can call this site's tools (webmcp.js) */
(function () {
  var y = document.getElementById('year');
  if (y) y.textContent = String(new Date().getFullYear());

  var darkQuery = window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;
  var themeMeta = document.querySelector('meta[name="color-scheme"]');
  var lightThemeColor = document.getElementById('theme-color-light');
  var darkThemeColor = document.getElementById('theme-color-dark');
  var themeButtons = Array.prototype.slice.call(
    document.querySelectorAll('[data-theme-value]')
  );
  var currentThemeMode = 'auto';

  function readStoredTheme() {
    try {
      var saved = localStorage.getItem('color-scheme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (e) {}
    return 'auto';
  }

  function syncThemeColorMeta(mode) {
    if (lightThemeColor) {
      lightThemeColor.content = mode === 'dark' ? '#000000' : '#fcfcfa';
    }
    if (darkThemeColor) {
      darkThemeColor.content = mode === 'light' ? '#fcfcfa' : '#000000';
    }
  }

  function syncThemeUI(mode) {
    var osIsDark = Boolean(darkQuery && darkQuery.matches);
    for (var i = 0; i < themeButtons.length; i++) {
      var btn = themeButtons[i];
      var val = btn.getAttribute('data-theme-value');
      var active = val === mode;
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
      if (val === 'auto') {
        btn.setAttribute(
          'aria-label',
          'Auto (currently ' + (osIsDark ? 'dark' : 'light') + ')'
        );
      }
    }
  }

  function notifyThemeChange() {
    try {
      document.dispatchEvent(new Event('rastreus:themechange'));
    } catch (e) {}
  }

  function applyTheme(mode, persist) {
    currentThemeMode = mode === 'light' || mode === 'dark' ? mode : 'auto';
    if (themeMeta) {
      themeMeta.content = currentThemeMode === 'auto' ? 'light dark' : currentThemeMode;
    }
    syncThemeColorMeta(currentThemeMode);
    syncThemeUI(currentThemeMode);
    if (persist) {
      try {
        if (currentThemeMode === 'auto') {
          localStorage.removeItem('color-scheme');
        } else {
          localStorage.setItem('color-scheme', currentThemeMode);
        }
      } catch (e) {}
    }
    notifyThemeChange();
  }

  // A chosen theme arrives as the pages do: dissolved in, block by block (styles.css)
  var stillQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  function chooseTheme(mode) {
    var root = document.documentElement;
    if (!document.startViewTransition || document.hidden || !stillQuery || stillQuery.matches) {
      return applyTheme(mode, true);
    }
    root.classList.add('is-dissolving');
    var change = document.startViewTransition(function () { applyTheme(mode, true); });
    latest = change;
    change.ready.catch(function () {}); // a second press skips the first dissolve
    change.finished.finally(function () {
      if (latest === change) root.classList.remove('is-dissolving');
    });
  }
  var latest = null;

  currentThemeMode = readStoredTheme();
  syncThemeColorMeta(currentThemeMode);
  syncThemeUI(currentThemeMode);

  if (themeButtons.length > 0) {
    var moveThemeSelection = function (index, focusBtn) {
      var len = themeButtons.length;
      var next = ((index % len) + len) % len;
      var target = themeButtons[next];
      chooseTheme(target.getAttribute('data-theme-value'));
      if (focusBtn) target.focus();
    };

    for (var ti = 0; ti < themeButtons.length; ti++) {
      (function (idx, btn) {
        btn.addEventListener('click', function () {
          chooseTheme(btn.getAttribute('data-theme-value'));
        });
        btn.addEventListener('keydown', function (e) {
          var key = e.key;
          if (key === 'ArrowRight' || key === 'ArrowDown') {
            e.preventDefault();
            moveThemeSelection(idx + 1, true);
          } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
            e.preventDefault();
            moveThemeSelection(idx - 1, true);
          } else if (key === 'Home') {
            e.preventDefault();
            moveThemeSelection(0, true);
          } else if (key === 'End') {
            e.preventDefault();
            moveThemeSelection(themeButtons.length - 1, true);
          }
        });
      })(ti, themeButtons[ti]);
    }
  }

  window.addEventListener('storage', function (e) {
    if (e.key === 'color-scheme' || e.key === null) {
      applyTheme(readStoredTheme(), false);
    }
  });

  if (darkQuery) {
    var onSystemChange = function () {
      syncThemeUI(currentThemeMode);
      notifyThemeChange();
    };
    if (darkQuery.addEventListener) {
      darkQuery.addEventListener('change', onSystemChange);
    } else if (darkQuery.addListener) {
      darkQuery.addListener(onSystemChange);
    }
  }

  // Tapping the current nav link while scrolled returns quietly to the top.
  var currentNav = document.querySelector('.site-nav a[aria-current="page"]');
  if (currentNav) {
    currentNav.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (window.scrollY > 24) {
        e.preventDefault();
        window.scrollTo({
          top: 0,
          behavior: stillQuery && stillQuery.matches ? 'auto' : 'smooth'
        });
      }
    });
  }
})();

// WebMCP is a draft that few browsers have. Only those that do fetch the tools.
(function () {
  try {
    var context = document.modelContext;
    if (!context || typeof context.registerTool !== 'function') return;
    var tools = document.createElement('script');
    tools.src = new URL('webmcp.js', document.currentScript.src).href;
    if (typeof context.waitForToolsUntil === 'function') {
      context.waitForToolsUntil(new Promise(function (done) { tools.onload = tools.onerror = done; }));
    }
    document.head.appendChild(tools);
  } catch (e) {} // The draft may change; the page must not notice.
})();
