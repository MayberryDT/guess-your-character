// Resolves every deck card to a picture URL and records where it came from.
// Usage: node tools/art/resolve.mjs [--refresh]
// Writes tools/art/resolved.json (card name -> { kind, url, page, credit, site }).
import { C, W } from '../../public/deck.js';
import { readJson, writeJson, normTitle, pool, get, wikiPages, wikiSearch, fandomPages, fandomSearch, commonsImage, chunk } from './lib.mjs';

const REFRESH = process.argv.includes('--refresh');
const wikis = readJson('wikis.json', {});
const overrides = readJson('overrides.json', {});
const resolved = REFRESH ? {} : readJson('resolved.json', {});
const fixed = readJson('fixed.json', {}); // hand-verified: name -> resolved entry, wins over everything

const cards = new Map();
for (const c of C) if (!cards.has(c.n)) cards.set(c.n, c);
const names = [...cards.keys()];
const FICTION = c => c.w < 12;

// ---- Catalogues: League of Legends champions and Pokémon -----------------
const champions = new Map();
const latest = (await get('https://ddragon.leagueoflegends.com/api/versions.json'))[0];
const champData = await get(`https://ddragon.leagueoflegends.com/cdn/${latest}/data/en_US/champion.json`);
for (const ch of Object.values(champData.data)) champions.set(normTitle(ch.name), ch);
champions.set('nunu', champions.get('nunu and willump'));
champions.set('wukong', champions.get('monkey king') || [...champions.values()].find(c => c.id === 'MonkeyKing'));

const pokemon = new Map();
const pokeList = await get('https://pokeapi.co/api/v2/pokemon/?limit=2000');
for (const p of pokeList.results) pokemon.set(normTitle(p.name.replace(/-/g, ' ')), { id: p.url.match(/\/(\d+)\/?$/)[1], name: p.name });

// ---- Pass 1: bulk title lookups ------------------------------------------
const pending = names.filter(n => !resolved[n] && !fixed[n]);
console.log(`${names.length} cards, ${pending.length} to resolve`);

const wp = await wikiPages(pending);
console.log(`wikipedia title hits: ${wp.size}`);

const byWiki = new Map();
for (const n of pending) {
  const wiki = wikis[cards.get(n).s];
  if (!wiki || wiki === 'wikipedia' || wiki.startsWith('#')) continue;
  if (!byWiki.has(wiki)) byWiki.set(wiki, []);
  byWiki.get(wiki).push(n);
}
const fd = new Map();
await pool([...byWiki.keys()], 3, async wiki => {
  const got = await fandomPages(wiki, byWiki.get(wiki));
  fd.set(wiki, got);
});
console.log(`fandom wikis queried: ${fd.size}, hits: ${[...fd.values()].reduce((s, m) => s + m.size, 0)}`);

// ---- Pass 2: assign per card --------------------------------------------
const left = [];
for (const n of pending) {
  const c = cards.get(n);
  const key = normTitle(n);
  const wiki = wikis[c.s];

  if (champions.has(key)) {
    const ch = champions.get(key);
    resolved[n] = {
      kind: 'lol',
      url: `https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${ch.id}_0.jpg`,
      page: `https://leagueoflegends.fandom.com/wiki/${encodeURIComponent(ch.name)}`,
      credit: 'Riot Games, League of Legends',
      site: 'League of Legends',
    };
    continue;
  }
  if (pokemon.has(key)) {
    const { id, name } = pokemon.get(key);
    resolved[n] = {
      kind: 'poke',
      url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`,
      page: `https://bulbapedia.bulbagarden.net/wiki/${encodeURIComponent(name.replace(/(^|-)([a-z])/g, (_, a, b) => a + b.toUpperCase()))}`,
      credit: 'Pokémon official artwork',
      site: 'Pokémon',
    };
    continue;
  }
  const wikiHit = wiki && fd.get(wiki)?.get(n);
  const wpHit = wp.get(n);
  const ordered = FICTION(c) ? [['fandom', wikiHit, wiki], ['wp', wpHit]] : [['wp', wpHit], ['fandom', wikiHit, wiki]];
  const pick = ordered.find(x => x[1]);
  if (pick) { resolved[n] = toEntry(pick); continue; }
  left.push(n);
}
console.log(`assigned ${Object.keys(resolved).length}, left ${left.length}`);

function toEntry([kind, hit, wiki]) {
  if (kind === 'wp') return { kind: 'wp', url: hit.thumb, page: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(hit.page.replace(/ /g, '_')), credit: 'Wikipedia: ' + hit.page, site: 'Wikipedia' };
  return { kind: 'fandom', url: hit.thumb, page: `https://${wiki}.fandom.com/wiki/` + encodeURIComponent(hit.page.replace(/ /g, '_')), credit: `${wiki} wiki: ${hit.page}`, site: `${wiki}.fandom.com` };
}

// ---- Pass 3: variants, alternate titles, and search ---------------------
const variants = n => {
  const c = cards.get(n);
  const out = new Set([n]);
  const bare = n.replace(/^(The|A|An)\s+/i, '');
  if (bare !== n) out.add(bare);
  const head = n.replace(/^(The|A|An)\s+/i, '').split(/ the /).shift();
  if (head && head !== n && head !== bare && head.length > 3) out.add(head);
  const words = n.replace(/^(The|A|An)\s+/i, '').split(/\s+/).filter(Boolean);
  if (words.length === 2) out.add(words.slice().reverse().join(' '));
  if (words.length === 3) out.add(words.slice().reverse().join(' '));
  for (const t of [...out]) {
    out.add(`${t} (character)`);
    if (c.s) out.add(`${t} (${c.s})`);
  }
  out.add(`${n} (disambiguation)`);
  return [...out].filter(t => t !== n);
};

const still = [];
await pool(left, 6, async (n, i) => {
  const c = cards.get(n);
  const wiki = wikis[c.s];
  let entry = null;

  if (wiki && !wiki.startsWith('#')) {
    const hits = await fandomPages(wiki, variants(n));
    const hit = [...hits.values()][0];
    if (hit) entry = toEntry(['fandom', hit, wiki]);
    if (!entry) {
      const query = c.s && c.s !== n ? `${n} ${c.s}` : n;
      for (const title of await fandomSearch(wiki, query)) {
        if (normTitle(title).replace(/ /g, '').startsWith(normTitle(n).replace(/ /g, '')) || normTitle(n).includes(normTitle(title))) {
          const page = await fandomPages(wiki, [title]);
          const h = page.get(title);
          if (h) { entry = toEntry(['fandom', h, wiki]); break; }
        }
      }
    }
  }
  if (!entry) {
    const hits = await wikiPages([...new Set([`${n} (${c.s || 'character'})`, `${n} (character)`, n.replace(/^(The|A|An)\s+/i, '')])]);
    const h = [...hits.values()][0];
    if (h) entry = toEntry(['wp', h]);
  }
  if (!entry) {
    for (const title of await wikiSearch(`${n} ${c.s || ''}`)) {
      const norm = normTitle(title).replace(/ /g, '');
      if (!norm.startsWith(normTitle(n).replace(/ /g, ''))) continue;
      const hits = await wikiPages([title]);
      const h = hits.get(title);
      if (h) { entry = toEntry(['wp', h]); break; }
    }
  }
  if (!entry && c.w >= 12) {
    const term = n.replace(/^(The|A|An)\s+/i, '');
    const hit = await commonsImage(term);
    if (hit) entry = { kind: 'commons', url: hit.thumb, page: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(hit.page.replace(/ /g, '_')), credit: 'Wikimedia Commons: ' + hit.page.replace(/^File:/, ''), site: 'Wikimedia Commons' };
  }
  if (entry) resolved[n] = entry;
  else still.push(n);
  if (i % 40 === 0) {
    writeJson('resolved.json', Object.fromEntries(Object.entries(resolved).sort((a, b) => a[0].localeCompare(b[0]))));
    process.stdout.write(`  resolved ${i}/${left.length}\r`);
  }
});

for (const [n, e] of Object.entries(fixed)) resolved[n] = e;
writeJson('resolved.json', Object.fromEntries(Object.entries(resolved).sort((a, b) => a[0].localeCompare(b[0]))));

const total = names.length;
const byKind = {};
for (const n of names) { const k = resolved[n]?.kind || 'none'; byKind[k] = (byKind[k] || 0) + 1; }
console.log('coverage:', JSON.stringify(byKind), `${total - (byKind.none || 0)}/${total}`);
console.log('unresolved:', still.length);
console.log(still.join(' | '));
