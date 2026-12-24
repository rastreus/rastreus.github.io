// node game/perf/frame.mjs trace.json CHECKOUT [CHECKOUT ...]
// The frame path in headless Chrome, with the checkouts taking turns (ROUNDS=3).
// Write the trace with strata-cli --run befriend --seed 42 --trace trace.json.
// ASHORE=1 starts each replay on the old village road, outside the timer.
// Use the 659e1b1 trace with COMMANDS=111 for the shared opening before
// the mentor's dialogue diverges. Otherwise include NewRun as usual.
//   call, drawn: its first commands (COMMANDS=600) under reduced motion, µs a command by the
//     mode it ends in. `call` stops the clock when the command returns. `drawn` reads a pixel
//     back first, so it holds the drawing the canvas had only queued.
//   walk, cross: with motion on, a step in every frame Chrome presents, then the frames of a
//     shrine's crossing. The frame clock is let go, since a sleeping display gives 8 to 15 a
//     second. Frames a second, and µs a frame on the main thread by Chrome's own counters.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const { launch } = createRequire(import.meta.url)("../tests/chrome.js");
const [file, ...roots] = process.argv.slice(2);
const commands = JSON.parse(readFileSync(file, "utf8"));
const mainland = process.env.ASHORE === "1";
const seed = mainland ? commands.shift().NewRun.seed : null;
const trace = commands.slice(0, Number(process.env.COMMANDS || 600));
const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];

function replay(trace, read, seed) {
  if (seed !== null) ashore(seed);
  const ctx = document.querySelector("#strata-canvas").getContext("2d");
  const spent = { all: [0, trace.length] };
  for (const cmd of trace) {
    const start = performance.now();
    const { mode } = StrataGame.step(cmd);
    if (read) ctx.getImageData(0, 0, 1, 1);
    const us = (performance.now() - start) * 1000;
    spent.all[0] += us;
    spent[mode] = [us + (spent[mode]?.[0] || 0), 1 + (spent[mode]?.[1] || 0)];
  }
  return Object.fromEntries(Object.entries(spent).map(([mode, [us, n]]) => [mode, us / n]));
}

function stand(x, y) {
  const save = JSON.parse(StrataGame.save());
  StrataGame.load(JSON.stringify({ ...save, toast: "", player: { ...save.player, map_id: "shallows", x, y } }));
}
async function walk() {
  let frames = 0;
  const start = performance.now();
  while (performance.now() - start < 1500) {
    await new Promise(requestAnimationFrame);
    StrataGame.step({ Move: frames++ & 8 ? "Right" : "Left" });
  }
  return { frames, ms: performance.now() - start };
}
async function cross() {
  let frames = 0, ms = 0;
  for (let i = 0; i < 6; i++) {
    stand(4, 4); // the shrine is the step above
    StrataGame.step({ Move: "Up" });
    const start = performance.now();
    for (; performance.now() - start < 270; frames++) await new Promise(requestAnimationFrame);
    ms += performance.now() - start;
  }
  return { frames, ms };
}

async function visit(root) {
  const chrome = await launch({ root, flags: ["--disable-gpu-vsync", "--disable-frame-rate-limit"] });
  const out = {};
  try {
    const still = await chrome.open("game.html", { still: true });
    await still.until("window.StrataGame");
    await still.run(replay, trace, true, seed); // the drawings load
    await still.pause(300);
    out.call = await still.run(replay, trace, false, seed);
    out.drawn = await still.run(replay, trace, true, seed);
    const page = await chrome.open("game.html", { scale: 2 });
    await page.until("window.StrataGame");
    await page.run(`${stand}; ashore(42); stand(9, 9)`);
    await page.pause(500);
    await page.tell("Performance.enable", { timeDomain: "threadTicks" });
    const counters = async () => Object.fromEntries((await page.tell("Performance.getMetrics")).metrics.map(m => [m.name, m.value * 1e6]));
    for (const part of [walk, cross]) {
      await page.run(part); // once to warm
      await page.run("stand(9, 9)");
      const before = await counters();
      const { frames, ms } = await page.run(part);
      const after = await counters();
      out[part.name] = { fps: frames * 1000 / ms };
      for (const key of ["Task", "Script", "Layout", "RecalcStyle"]) out[part.name][key] = (after[key + "Duration"] - before[key + "Duration"]) / frames;
    }
    const errors = [...still.errors, ...page.errors];
    if (errors.length) throw Error(errors.join("\n"));
  } finally {
    await chrome.close();
  }
  return out;
}

const seen = roots.map(() => []);
for (let round = 0; round < Number(process.env.ROUNDS || 3); round++) {
  // Turn about, so neither always follows the other
  const turn = roots.map((_, i) => i);
  for (const i of round % 2 ? turn.reverse() : turn) seen[i].push(await visit(resolve(roots[i])));
}
seen.forEach((runs, i) => {
  console.log(roots[i]);
  for (const part of Object.keys(runs[0])) {
    console.log(" ", part, Object.keys(runs[0][part]).map(k => `${k} ${median(runs.map(r => r[part][k])).toFixed(0)} [${runs.map(r => r[part][k].toFixed(0)).join(" ")}]`).join(", "));
  }
});
process.exit(); // a closing socket can hold Node open for minutes
