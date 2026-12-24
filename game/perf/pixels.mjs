// node game/perf/pixels.mjs CHECKOUT_A CHECKOUT_B trace.json [trace.json ...]
// Every pixel of the country's picture in two checkouts, over the same commands on the same
// stopped clock: light and dark, still and moving, crossings, and the canvas at 2 and 3.
// CASE=dark takes only the cases with that in their names.
// Battles and the title turn on timers of their own, and are left to the tests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const { launch } = createRequire(import.meta.url)("../tests/chrome.js");
const [a, b, ...files] = process.argv.slice(2);
const traces = files.map(f => JSON.parse(readFileSync(f, "utf8")));
const CASES = [
  { name: "still light 1440", still: true },
  { name: "still dark 390 touch, 3x", still: true, dark: true, width: 390, height: 844, scale: 3, touch: true },
  { name: "moving light 390 touch, 3x", width: 390, height: 844, scale: 3, touch: true },
  { name: "moving dark 1440", dark: true },
  { name: "moving light, full screen, canvas at 3", full: true, width: 1000, height: 700, scale: 2 }
].filter(c => c.name.includes(process.env.CASE || ""));

// Frames are asked for by hand, so both checkouts draw the same ones.
function stopClocks() {
  let now = 1e6, queue = [];
  Date.now = () => now;
  performance.now = () => now;
  window.requestAnimationFrame = f => queue.push(f);
  window.cancelAnimationFrame = id => { if (id) queue[id - 1] = null; };
  window.setInterval = () => 0;
  window.nextFrame = ms => {
    now += ms;
    const due = queue;
    queue = queue.map(() => null); // a handle is a place in the queue
    due.forEach(f => f && f(now));
    if (queue.every(f => !f)) queue = [];
  };
}

function replay(trace, frames, hashed) {
  const canvas = document.querySelector("#strata-canvas"), ctx = canvas.getContext("2d");
  const words = document.querySelector("#strata-text"), marks = [];
  const mark = (c, x) => {
    const px = new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer);
    let h = 7;
    for (let i = 0; i < px.length; i++) h = Math.imul(h ^ px[i], 16777619);
    return h >>> 0;
  };
  const kinds = {};
  trace.forEach((cmd, i) => {
    const view = StrataGame.step(cmd);
    for (let f = 0; f <= frames; f++) {
      if (f) window.nextFrame(45);
      if (!hashed || view.battle || view.mode === "title" || view.mode === "victory") continue;
      kinds[view.map.id + " " + view.mode] = (kinds[view.map.id + " " + view.mode] || 0) + 1;
      marks.push(mark(canvas, ctx));
      if (i % 40 === 0) marks.push(mark(words, words.getContext("2d")));
    }
    if (!frames) window.nextFrame(37);
  });
  return { marks, kinds, size: canvas.width };
}

async function look(root, { name, full, ...how }) {
  const chrome = await launch({ root: resolve(root) });
  try {
    const page = await chrome.open("links.html", how);
    await page.tell("Page.addScriptToEvaluateOnNewDocument", { source: `(${stopClocks})()` });
    await page.go("game.html");
    await page.until("window.StrataGame");
    if (full) {
      await page.run(() => {
        const button = document.querySelector("#strata-full"); // a checkout from before the strip had it
        if (button) button.click();
        else StrataGame.press("full-screen");
      });
      await page.pause(400);
    }
    const out = [];
    for (const trace of traces) {
      // The whole journey once. What moves is four pictures a command, so it takes a part.
      const part = trace.slice(0, !how.still ? 600 : how.dark ? 1200 : trace.length);
      await page.run(replay, part, 0, false); // the drawings load
      await page.pause(300);
      out.push(await page.run(replay, part, how.still ? 0 : 3, true));
    }
    assert.deepEqual(page.errors, [], name);
    return out;
  } finally {
    await chrome.close();
  }
}

await Promise.all(CASES.map(async c => {
  const [one, two] = await Promise.all([look(a, c), look(b, c)]);
  one.forEach((run, t) => {
    const other = two[t];
    assert.equal(run.marks.length, other.marks.length);
    const off = run.marks.filter((m, i) => m !== other.marks[i]).length;
    console.log(`${c.name}: ${files[t].split("/").pop()}, canvas ${run.size}, ${run.marks.length} pictures, ${new Set(run.marks).size} distinct, ${off} differ; ${Object.keys(run.kinds).length} places and modes`);
    if (off) process.exitCode = 1;
  });
}));
process.exit(); // a closing socket can hold Node open for minutes
