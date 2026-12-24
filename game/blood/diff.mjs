import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const wasm = readFileSync(process.argv[2]);
const { instance } = await WebAssembly.instantiate(wasm);
const { walkable, __wasm_call_ctors } = instance.exports;
__wasm_call_ctors?.();
const rows = readFileSync(process.argv[3], "utf8").trim().split("\n")
  .map(line => line.split(" ").map(Number));
assert.equal(new Set(rows.map(([tile, mask]) => [tile, mask].join())).size, 544);
for (const [tile, mask, expected] of rows) {
  assert.equal(walkable(tile, mask), expected, `tile ${tile}, inventory ${mask}`);
}

// Includes JS loop and boundary, excludes compilation and inventory encoding.
const inputs = Int32Array.from(rows.flat());
const total = rows.reduce((sum, row) => sum + row[2], 0);
const samples = [];
for (let trial = 0; trial < 10; trial++) {
  let sum = 0;
  const start = performance.now();
  for (let repeat = 0; repeat < 2000; repeat++) {
    for (let i = 0; i < inputs.length; i += 3) {
      sum += walkable(inputs[i], inputs[i + 1]);
    }
  }
  const elapsed = performance.now() - start;
  assert.equal(sum, total * 2000);
  if (trial) samples.push(elapsed * 1e6 / (2000 * rows.length));
}
console.log(JSON.stringify({
  matched: rows.length, bytes: wasm.length, node: process.version,
  samples, ns: [...samples].sort((a, b) => a - b)[4],
}));
