import { readFileSync } from 'node:fs';

export function drawing(id) {
  const svg = readFileSync(new URL(id === 'mola-strata' ? 'avatar.svg' : id === 'strata-roundel' ? 'roundel.svg' : `creature-${id}.svg`, new URL('../', import.meta.url)), 'utf8');
  const n = +svg.match(/viewBox="0 0 (\d+)/)[1], ink = new Uint8Array(n * n);
  for (const box of [...svg.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\3z/g), ...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)]) {
    const [x, y, w, h] = box.slice(1, 5).map(Number);
    for (let j = y; j < y + h; j++) ink.fill(1, j * n + x, j * n + x + w);
  }
  return ink;
}
