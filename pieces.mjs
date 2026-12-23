#!/usr/bin/env node
/* rastreus.com — the eighty pieces, written out from the one place they are described.

   That place is Strata's species table, game/crates/strata-core/src/species.rs: the
   game's cast of sixty-four, then the pieces only the gallery has. The distinctives,
   and the matrix battles strike by, are beside it in distinctive.rs. This script reads
   all of it and writes what the pages need:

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
      distinctive: pick('distinctive', '(\\w+)'),
      skill: text('skill_name'),
      effect: EFFECTS[pick('skill_kind', '(\\w+)')],
      hp: number('base_hp'),
      attack: number('base_atk'),
      defence: number('base_def'),
      note: text('field_note') // the short form, for llms.txt; the pages have no use for it
    };
  });
}

// The five distinctives, and what each blow is multiplied by: the game's own matrix, a
// row for whoever strikes and a column for whoever is struck.
export function readDistinctives(rust = read('game/crates/strata-core/src/distinctive.rs')) {
  const body = (open) => {
    const from = rust.indexOf(open);
    if (from < 0) throw new Error(`distinctive.rs: no ${open}`);
    return rust.slice(from, rust.indexOf('\n    }\n', from));
  };
  const said = (fn) => Object.fromEntries([...body(`pub fn ${fn}(`).matchAll(/(\w+) => "([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const [english, gloss] = [said('english'), said('gloss')];
  const times = Object.fromEntries([...body('fn quarters(').matchAll(/(\w+) => (\d+)/g)].map((m) => [m[1], m[2] / 4]));
  const names = rust.match(/ALL: \[Distinctive; 5\] = \[(.*?)\]/)[1].split(', ');
  const matrix = rust.match(/MATRIX: .*? = \[\n(.*?)\n\];/s)[1].split('\n').filter((row) => row.includes('*/'))
    .map((row) => row.match(/\*\/ \[(.*?)\]/)[1].split(', ').map((force) => times[force]));
  const reasons = [...rust.match(/REASONS: .*? = \[\n(.*?)\n\];/s)[1].matchAll(/\((\w+), (\w+), "([^"]+)"\)/g)].map((m) => m.slice(1));
  if (matrix.length !== 5 || matrix.flat().some((n) => !(n > 0)) || reasons.length !== 10) throw new Error('distinctive.rs: the matrix does not read');
  return { kinds: names.map((name) => ({ name, english: english[name], gloss: gloss[name] })), matrix, reasons };
}

const numberOf = (i) => String(i + 1).padStart(3, '0');

function script(pieces, distinctives) {
  const rows = pieces.map(({ note, ...piece }) => '  ' + JSON.stringify(piece));
  const line = (list) => list.map((item) => '    ' + JSON.stringify(item)).join(',\n');
  return `/* pieces.js — the eighty pieces, in order, and the five distinctives they have
   between them. Written by pieces.mjs from Strata's species table and its matrix
   (species.rs and distinctive.rs in game/crates/strata-core/src). Change those, not this. */
window.RastreusPieces = [
${rows.join(',\n')}
];
window.RastreusDistinctives = {
  "kinds": [
${line(distinctives.kinds)}
  ],
  "matrix": [
${line(distinctives.matrix)}
  ],
  "reasons": [
${line(distinctives.reasons)}
  ]
};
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
    `Layer: ${p.layer}. Temperament: ${p.temperament}. Distinctive: ${p.distinctive}. Skill: ${p.skill}, ${p.effect}. ` +
    `Base: HP ${p.hp}, attack ${p.attack}, defence ${p.defence}.`).join('\n');
}

// The Bestiary's page of distinctives, in words.
function glossary({ kinds, matrix, reasons }) {
  const row = (cells) => `| ${cells.join(' | ')} |`;
  return [
    row(['Strikes', ...kinds.map((kind) => kind.name)]),
    row(['---', ...kinds.map(() => '---')]),
    ...kinds.map((kind, i) => row([kind.name, ...matrix[i].map((n) => '×' + n)])),
    '',
    ...kinds.map((kind) => `- ${kind.name}, ${kind.english}. ${kind.gloss} ` +
      reasons.filter(([over]) => over === kind.name).map(([, under, why]) => `Over ${under}: ${why}`).join(' '))
  ].join('\n');
}

function between(text, open, body, close) {
  const from = text.indexOf(open);
  const to = text.indexOf(close);
  if (from < 0 || to < from) throw new Error(`the marks are missing: ${open}`);
  return text.slice(0, from + open.length) + '\n' + body + '\n' + text.slice(to);
}

// Every file this script keeps, as it ought to be.
export function render(pieces = readPieces(), distinctives = readDistinctives()) {
  return {
    'pieces.js': script(pieces, distinctives),
    'gallery.html': between(read('gallery.html'), '<!-- pieces: written by pieces.mjs -->', index(pieces), '          <!-- /pieces -->'),
    'llms.txt': between(read('llms.txt'), '<!-- pieces: written by pieces.mjs -->', short(pieces), '<!-- /pieces -->'),
    'llms-full.txt': between(
      between(read('llms-full.txt'), '<!-- pieces: written by pieces.mjs -->', full(pieces), '<!-- /pieces -->'),
      '<!-- distinctives: written by pieces.mjs -->', glossary(distinctives), '<!-- /distinctives -->')
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [file, text] of Object.entries(render())) {
    if (file !== 'pieces.js' && text === read(file)) continue;
    writeFileSync(here(file), text);
    console.log('wrote ' + file);
  }
}
