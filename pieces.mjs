#!/usr/bin/env node
/* rastreus.com — the seventy-two pieces, written out from the one place they are described.

   That place is Strata's species table, game/crates/strata-core/src/species.rs: the
   game's cast of sixty-four, then the pieces only the gallery has. This script reads
   both and writes what the pages need:

     node pieces.mjs

     pieces.js       the data the gallery, the game's Bestiary, and the agent tools read
     gallery.html    the index, as plain links, so it works without scripts
     llms.txt        the list of pieces, in short
     llms-full.txt   the same list in full

   In the last three it replaces only what lies between "pieces" and "/pieces" marks.
   Node only, no packages. Run it by hand after changing the table, never as a build step.
   game/tests/pieces.test.js fails if anything here is out of date, or if the compiled
   game disagrees. */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const read = (name) => readFileSync(here(name), 'utf8');
const SITE = 'https://rastreus.com/';

// What each kind of skill does for you in battle: battle.rs, in a few words.
const EFFECTS = {
  HealTrust: 'heals you and lifts Trust',
  Strike: 'strikes for damage',
  Ward: 'raises a ward and lifts Trust',
  RevealTrust: 'reveals what a creature likes and lifts Trust',
  Soften: 'softens attacks and lifts Trust'
};

export function readPieces(rust = read('game/crates/strata-core/src/species.rs')) {
  const strata = [...rust.match(/STRATA: \[&str; \d+\] = \[(.*?)\];/s)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const rows = rust.split(/^    SpeciesDef \{$/m).slice(1);
  return rows.map((row, i) => {
    const pick = (key, value) => {
      const found = row.match(new RegExp(`\\b${key}: ${value}[,\\s]`));
      if (!found) throw new Error(`species.rs: no ${key} in row ${i}`);
      return found[1];
    };
    const text = (key) => pick(key, '"([^"\\\\]+)"');
    const number = (key) => Number(pick(key, '(\\d+)'));
    if (number('id') !== i) throw new Error(`species.rs: row ${i} is out of order`);
    return {
      id: text('slug'),
      name: text('name'),
      art: text('svg_file'),
      description: text('description'),
      layer: strata[number('stratum')],
      temperament: pick('temperament', '(\\w+)'),
      skill: text('skill_name'),
      effect: EFFECTS[pick('skill_kind', '(\\w+)')],
      hp: number('base_hp'),
      attack: number('base_atk'),
      defence: number('base_def'),
      note: text('field_note') // the short form, for llms.txt; the pages have no use for it
    };
  });
}

const numberOf = (i) => String(i + 1).padStart(3, '0');

function script(pieces) {
  const rows = pieces.map(({ note, ...piece }) => '  ' + JSON.stringify(piece));
  return `/* pieces.js — the seventy-two pieces, in order. Written by pieces.mjs from Strata's
   species table (game/crates/strata-core/src/species.rs). Change that, not this. */
window.RastreusPieces = [
${rows.join(',\n')}
];
`;
}

function index(pieces) {
  // The first rows are on screen at once. The rest can wait for the scroll.
  return pieces.map((p, i) => `          <li id="${p.id}"><a class="dex-entry" href="${p.art}"><span class="dex-no">${numberOf(i)}</span><span class="piece-frame"><img class="piece-art" src="${p.art}" alt="" width="128" height="128"${i < 32 ? '' : ' loading="lazy"'} decoding="async" /></span><span class="piece-name">${p.name}</span></a></li>`).join('\n');
}

function short(pieces) {
  return pieces.map((p) => {
    const side = p.art === 'avatar.svg' ? 64 : 128;
    return `- [${p.name}](${SITE}${p.art}): ${side}×${side}; ${p.note[0].toLowerCase()}${p.note.slice(1).replace(/\.$/, '')}`;
  }).join('\n');
}

function full(pieces) {
  return pieces.map((p, i) => `- ${numberOf(i)} ${p.name} — ${SITE}${p.art} — ${p.description}. ` +
    `Layer: ${p.layer}. Temperament: ${p.temperament}. Skill: ${p.skill}, ${p.effect}. ` +
    `Base: HP ${p.hp}, attack ${p.attack}, defence ${p.defence}.`).join('\n');
}

function between(file, open, body, close) {
  const text = read(file);
  const from = text.indexOf(open);
  const to = text.indexOf(close);
  if (from < 0 || to < from) throw new Error(`${file}: the pieces marks are missing`);
  return text.slice(0, from + open.length) + '\n' + body + '\n' + text.slice(to);
}

// Every file this script keeps, as it ought to be.
export function render(pieces = readPieces()) {
  return {
    'pieces.js': script(pieces),
    'gallery.html': between('gallery.html', '<!-- pieces: written by pieces.mjs -->', index(pieces), '          <!-- /pieces -->'),
    'llms.txt': between('llms.txt', '<!-- pieces: written by pieces.mjs -->', short(pieces), '<!-- /pieces -->'),
    'llms-full.txt': between('llms-full.txt', '<!-- pieces: written by pieces.mjs -->', full(pieces), '<!-- /pieces -->')
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [file, text] of Object.entries(render())) {
    if (file !== 'pieces.js' && text === read(file)) continue;
    writeFileSync(here(file), text);
    console.log('wrote ' + file);
  }
}
