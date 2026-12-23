import { workerData } from 'node:worker_threads';
import assert from 'node:assert/strict';
import { MODELS, cut } from '../../views.mjs';

for (const { id, samples } of workerData) {
  for (const [v, expected] of samples) {
    assert.ok(Buffer.from(cut(MODELS[id], v)).equals(expected), `${id} ${v}: run node views.mjs ${id}`);
  }
}
