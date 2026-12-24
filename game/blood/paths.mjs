import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Holds path.blood to every answer of the Rust search, then times it at several batch
// sizes. "boundary" is a search with everything one live call would need: the tiles copied
// in, the call, and the answers copied out. Making the tiles is Rust's pack_ns, and extra.
const wasm = readFileSync(process.argv[2]);
const rust = JSON.parse(readFileSync(process.argv[4], "utf8"));
const { exports: blood } = (await WebAssembly.instantiate(wasm)).instance;
blood.__wasm_call_ctors?.();

const raw = readFileSync(process.argv[3]);
const file = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const searches = [];
for (let at = 0; at < file.byteLength;) {
  const [width, size, count] = new Uint32Array(file, at, 3);
  const starts = new Uint32Array(file, at += 12, count);
  const tiles = new Uint8Array(file, at += count * 4, size);
  const answers = new Uint8Array(file, at += size, count);
  at = Math.ceil((at + count) / 4) * 4;
  starts.forEach((start, i) => searches.push({ width, size, start, tiles, answer: answers[i] }));
}
assert.equal(searches.length, rust.searches);

const MOST = 1024;
const largest = searches.reduce((most, s) => Math.max(most, s.size), 0);
const room = bytes => {
  const at = blood.blood_alloc(bytes, 16) >>> 0;
  assert.ok(at, "out of memory");
  return at;
};
const at = {
  heads: room(MOST * 12), tiles: room(MOST * largest), queue: room(largest * 2),
  first: room(largest), out: room(MOST),
};
const bytes = new Uint8Array(blood.memory.buffer);
const heads = new Uint32Array(blood.memory.buffer, at.heads, MOST * 3);

/** Answers `list[from..to]` in one call and copies the answers into `into`. */
function solve(list, from, to, into) {
  let used = 0;
  for (let i = from, h = 0; i < to; i++) {
    const s = list[i];
    heads[h++] = s.width;
    heads[h++] = s.size;
    heads[h++] = s.start;
    bytes.set(s.tiles, at.tiles + used);
    used += s.size;
  }
  const count = to - from;
  const done = blood.first_steps(at.heads, count * 3, at.tiles, used, at.queue, largest, at.first, largest, at.out, count);
  if (done !== count) throw new Error(`${done} of ${count} answered`);
  into.set(bytes.subarray(at.out, at.out + count), from);
}

const got = new Uint8Array(searches.length);
for (let i = 0; i < searches.length; i += MOST) solve(searches, i, Math.min(i + MOST, searches.length), got);
assert.equal(blood.memory.buffer, bytes.buffer, "memory moved under the views");
const wrong = searches.findIndex((s, i) => s.answer !== got[i]);
if (wrong >= 0) {
  const { tiles, ...s } = searches[wrong];
  assert.fail(`search ${wrong}: ${JSON.stringify(s)} got ${got[wrong]}`);
}

// An even sample keeps the mix of maps and distances.
const sample = searches.filter((_, i) => i % 12 === 0);
const answers = new Uint8Array(sample.length);
const middle = list => list.sort((a, b) => a - b)[list.length >> 1];
const timed = run => middle(Array.from({ length: 6 }, () => {
  const begun = performance.now();
  run();
  return (performance.now() - begun) * 1e6 / sample.length;
}).slice(1));
const ns = {};
for (const size of [1, 16, 256, MOST]) {
  ns[size] = timed(() => {
    for (let i = 0; i < sample.length; i += size) solve(sample, i, Math.min(i + size, sample.length), answers);
  });
}
// The same copies and an empty call, so what is left is the search.
const copy_ns = timed(() => {
  for (const s of sample) {
    bytes.set(s.tiles, at.tiles);
    blood.first_steps(at.heads, 0, at.tiles, 0, at.queue, 0, at.first, 0, at.out, 0);
  }
});
const tally = [0, 0, 0, 0, 0];
got.forEach(way => tally[way]++);
console.log(JSON.stringify({ matched: got.length, bytes: wasm.length, answers: tally, ns, copy_ns, ...rust }));
