// node perf/view.mjs web/strata.wasm trace.json [reference.wasm]
// Write each trace with strata-cli --run befriend --seed 42 --trace trace.json.
// Additional traces after the reference are checked outside the timer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function host(file) {
  const { exports: wasm } = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file)));
  const inputs = new Map();
  function prepare(trace) {
    return trace.map(command => {
      const text = JSON.stringify(command);
      if (!inputs.has(text)) {
        const bytes = Buffer.from(text);
        const ptr = wasm.wasm_alloc(bytes.length);
        new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
        inputs.set(text, [ptr, bytes.length]);
      }
      return inputs.get(text);
    });
  }
  function bytes(key) {
    return Buffer.from(wasm.memory.buffer, wasm["game_" + key + "_ptr"](), wasm["game_" + key + "_len"]());
  }
  wasm.game_init(42, 0);
  return { wasm, prepare, bytes };
}

function measure(run, count) {
  const samples = [];
  for (let i = 0; i < 11; i++) {
    const start = performance.now();
    run();
    const us = (performance.now() - start) * 1000 / count;
    if (i >= 2) samples.push(us);
  }
  return { samples, median: [...samples].sort((a, b) => a - b)[4] };
}

const [file, first, reference, ...others] = process.argv.slice(2);
const candidate = host(file);
const read = path => JSON.parse(readFileSync(path, "utf8"));
const commands = candidate.prepare(read(first));
assert.equal(commands.length, 3763);
const init = measure(() => {
  for (let i = 0; i < 100; i++) candidate.wasm.game_init(42, 0);
}, 100);
const step = measure(() => {
  for (const [ptr, len] of commands) {
    if (candidate.wasm.game_step(ptr, len)) throw Error("command rejected");
  }
}, commands.length);
console.log(JSON.stringify({ file, init, step }));

if (reference) {
  const oracle = host(reference);
  let count = 0;
  for (const path of [first, ...others]) {
    const trace = read(path);
    assert.ok(trace[0].NewRun);
    const a = candidate.prepare(trace);
    const b = oracle.prepare(trace);
    for (let i = 0; i < trace.length; i++) {
      assert.equal(candidate.wasm.game_step(...a[i]), 0);
      assert.equal(oracle.wasm.game_step(...b[i]), 0);
      for (const key of ["view", "events"]) {
        assert.ok(candidate.bytes(key).equals(oracle.bytes(key)), path + " " + i + " " + key);
      }
      count++;
    }
  }
  console.error(count, "matching views and events");
}
