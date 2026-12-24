// A real browser for the tests that need one: headless Chrome over its DevTools
// protocol. Node only, no packages. Set CHROME if it is not in the usual macOS place.
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '../..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json'
};
const KEYS = { Enter: 13, Escape: 27, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Tab: 9 };

function serve(root) {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    const file = path.join(root, name);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return res.writeHead(404).end();
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain' }).end(fs.readFileSync(file));
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// In the page: a journey already on the mainland, on the road into the village with an old
// save's bag and no hour, so that nobody is about but the maps' own people. Whatever is not
// about the Doorstep begins here, as `Game::ashore` does for the tests in Rust.
function ashore(seed) {
  StrataGame.begin(seed);
  const save = JSON.parse(StrataGame.save());
  localStorage.removeItem('strata-trail-v1');
  Object.assign(save, {
    mode: 'Overworld', dialogue: null, toast: 'Tide Village.',
    inventory: { SaltBiscuit: 2, Tidestone: 2, StrataTonic: 1 },
    player: { ...save.player, map_id: 'shallows', x: 7, y: 11, facing: 'Right' }
  });
  // Another journey between, so that this one has not stood on the island
  StrataGame.load(JSON.stringify({ ...save, seed: save.seed + 1 }));
  const view = StrataGame.load(JSON.stringify(save));
  StrataGame.persist();
  document.querySelector('#strata-status').textContent = '';
  return view;
}

// `root` serves another checkout, and `flags` are more of Chrome's own: both for game/perf.
async function launch({ root = ROOT, flags = [] } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'strata-chrome-'));
  const server = await serve(root);
  const site = `http://127.0.0.1:${server.address().port}/`;
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
    // Pages side by side: none may be slowed for lying behind another
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...flags, 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((resolve, reject) => {
    let said = '';
    chrome.stderr.on('data', chunk => {
      said += chunk;
      const found = said.match(/DevTools listening on (ws:\S+)/);
      if (found) resolve(found[1]);
    });
    chrome.on('error', reject);
    chrome.on('exit', () => reject(new Error('Chrome stopped: ' + said)));
  });
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  let last = 0;
  const waiting = new Map();
  const listeners = new Set();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) return listeners.forEach(hear => hear(message));
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  };
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      waiting.set(++last, { resolve, reject });
      socket.send(JSON.stringify({ id: last, method, params, sessionId }));
    });
  }

  // Each page is a visitor of its own: nothing stored by one is seen by the next.
  async function open(url, { width = 1440, height = 900, scale = 1, touch = false, dark = false, still = false } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const tell = (method, params) => send(method, params, sessionId);
    const errors = []; // what the console would show in red
    listeners.add(({ sessionId: from, method, params }) => {
      if (from !== sessionId) return;
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map(a => a.value || a.description).join(' '));
      if (method === 'Log.entryAdded' && params.entry.level === 'error' && (params.entry.url || site).startsWith(site)) errors.push(params.entry.text);
    });
    await Promise.all([tell('Page.enable'), tell('Runtime.enable'), tell('Log.enable')]);
    await tell('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch });
    await tell('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (touch) await tell('Emulation.setTouchEmulationEnabled', { enabled: true });
    await tell('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' },
        { name: 'prefers-reduced-motion', value: still ? 'reduce' : 'no-preference' }
      ]
    });

    // Runs in the page. Give it source, or a function and what to call it with.
    async function run(code, ...args) {
      const expression = typeof code === 'function' ? `(${code})(...${JSON.stringify(args)})` : code;
      const { result, exceptionDetails } = await tell('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    }
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    async function until(code, ...args) {
      for (let tries = 0; tries < 200; tries++) {
        if (await run(code, ...args).catch(() => false)) return;
        await pause(25);
      }
      throw new Error('Never came true: ' + code);
    }
    async function go(to) {
      await tell('Page.navigate', { url: new URL(to, site).href });
      await until('document.readyState === "complete" && location.href !== "about:blank"');
    }
    async function press(key) {
      const typed = key.length === 1 ? { text: key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) }
        : { windowsVirtualKeyCode: KEYS[key], ...(key === 'Enter' ? { text: '\r' } : {}) };
      await tell('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, ...typed });
      await tell('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, ...typed });
    }
    // A press where the thing is once it is still, so whatever covers it gets it instead
    async function click(selector) {
      const at = await run(async sel => {
        const el = document.querySelector(sel);
        await Promise.all(document.getAnimations().filter(a => a.effect.target?.contains(el)).map(a => a.finished));
        el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        const box = el.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }, selector);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await tell('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
      }
    }
    async function shot(file, whole = false) {
      const { data } = await tell('Page.captureScreenshot', { format: 'png', captureBeyondViewport: whole });
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    }
    await tell('Page.addScriptToEvaluateOnNewDocument', { source: `window.ashore = ${ashore}` });
    await go(url);
    return { site, errors, run, until, go, press, click, shot, pause, tell, type: async text => { for (const c of text) await press(c); } };
  }

  async function close() {
    socket.close();
    server.close();
    chrome.removeAllListeners('exit');
    const gone = new Promise(resolve => chrome.once('exit', resolve));
    chrome.kill();
    await gone;
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  return { open, close };
}

module.exports = { launch, missing: fs.existsSync(CHROME) ? false : 'needs Chrome; set CHROME to its path' };
