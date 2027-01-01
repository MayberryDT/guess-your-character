// Shared helpers for the card-art pipeline. Node only, no dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const ART_DIR = path.join(ROOT, 'tools/art');
export const UA = 'guesschar-card-art/1.0 (https://guesswho.tylermayberry.dev; mayberrydt@gmail.com)';
// Fandom's edge rejects a user agent that carries a URL, so use a plain one there.
export const uaFor = url => (/fandom\.com|wikia\.nocookie\.net/.test(url) ? 'guesschar-card-art/1.0' : UA);

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function get(url, { json = true, tries = 6, headers = {} } = {}) {
  const fandom = /fandom\.com|wikia\.nocookie\.net/.test(url);
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      // Fandom's edge rejects Node's TLS fingerprint for some requests, so use curl there.
      let text;
      if (fandom) {
        const args = ['-sSL', '--max-time', '30', '-A', 'guesschar-card-art/1.0', '-H', 'accept-language: en', url];
        ({ stdout: text } = await run('curl', args, { maxBuffer: 32 * 1024 * 1024 }));
        if (!/^[[{]/.test(text.trim())) throw new Error('429 throttled');
      } else {
        const r = await fetch(url, { headers: { 'user-agent': uaFor(url), 'accept-language': 'en', ...headers } });
        text = await r.text();
        if (r.status === 429 || r.status === 503) throw new Error(`${r.status} throttled`);
        if (!r.ok) throw new Error(`${r.status} ${text.slice(0, 80)}`);
      }
      if (json && !/^[[{]/.test(text.trim())) throw new Error(`not json ${text.slice(0, 80)}`);
      return json ? JSON.parse(text) : text;
    } catch (e) {
      last = e;
      await sleep(/429|throttled|503|busy/.test(e.message) ? 1500 * (i + 1) : 500 * (i + 1));
    }
  }
  throw last;
}

export async function getBinary(url, { tries = 4 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': uaFor(url) } });
      if (!r.ok) throw new Error(String(r.status));
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      last = e;
      await sleep(500 * (i + 1));
    }
  }
  throw last;
}

export const readJson = (file, fallback) => {
  try { return JSON.parse(fs.readFileSync(path.join(ART_DIR, file), 'utf8')); } catch { return fallback; }
};
export const writeJson = (file, value) =>
  fs.writeFileSync(path.join(ART_DIR, file), JSON.stringify(value, null, 1) + '\n');

export const chunk = (list, n) => {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
};

export const pool = async (items, limit, fn) => {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }));
  return results;
};

// The deck slug used for art file names. Must agree with public/shared.js picKey().
export const slug = name => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const normTitle = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/['’.:,!]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

// ---- Wikipedia (en) -------------------------------------------------------
export async function wikiPages(titles) {
  const out = new Map();
  for (const group of chunk(titles, 40)) {
    const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1'
      + '&prop=pageimages|pageprops&piprop=thumbnail&pithumbsize=600&pilicense=any&titles=' + encodeURIComponent(group.join('|'));
    const d = await get(url);
    const alias = new Map();
    for (const r of d.query?.redirects || []) alias.set(r.from, r.to);
    for (const n of d.query?.normalized || []) alias.set(n.from, n.to);
    const byTitle = new Map((d.query?.pages || []).map(p => [p.title, p]));
    for (const t of group) {
      const page = byTitle.get(alias.get(t) || t);
      if (!page || page.missing) continue;
      if (page.pageprops?.disambiguation) continue;
      if (!page.thumbnail) continue;
      out.set(t, { page: page.title, thumb: page.thumbnail.source });
    }
    await sleep(300);
  }
  return out;
}

export async function wikiSearch(query, limit = 5) {
  const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&list=search'
    + `&srlimit=${limit}&srsearch=${encodeURIComponent(query)}`;
  const d = await get(url);
  return (d.query?.search || []).map(s => s.title);
}

// ---- Fandom ---------------------------------------------------------------
export async function fandomPages(wiki, titles) {
  const out = new Map();
  const failed = [];
  for (const group of chunk(titles, 40)) {
    const url = `https://${wiki}.fandom.com/api.php?action=query&format=json&formatversion=2&redirects=1`
      + '&prop=pageimages&piprop=thumbnail&pithumbsize=600&titles=' + encodeURIComponent(group.join('|'));
    let d;
    try { d = await get(url); } catch (e) {
      failed.push(wiki);
      continue;
    }
    const alias = new Map();
    for (const r of d.query?.redirects || []) alias.set(r.from, r.to);
    for (const n of d.query?.normalized || []) alias.set(n.from, n.to);
    const byTitle = new Map((d.query?.pages || []).map(p => [p.title, p]));
    for (const t of group) {
      const page = byTitle.get(alias.get(t) || t);
      if (!page || page.missing || !page.thumbnail) continue;
      out.set(t, { page: page.title, thumb: page.thumbnail.source });
    }
    await sleep(250);
  }
  out.failed = failed;
  return out;
}

export async function fandomSearch(wiki, query, limit = 6) {
  const url = `https://${wiki}.fandom.com/api.php?action=query&format=json&formatversion=2&list=search`
    + `&srlimit=${limit}&srsearch=${encodeURIComponent(query)}`;
  try {
    const d = await get(url);
    return (d.query?.search || []).map(s => s.title);
  } catch { return []; }
}

// ---- Wikimedia Commons (for plain objects that Wikipedia has no lead image for)
export async function commonsImage(term, want) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search'
    + '&gsrnamespace=6&gsrlimit=12&gsrsearch=' + encodeURIComponent(term)
    + '&prop=imageinfo&iiprop=url|mime&iiurlwidth=600';
  let d;
  try { d = await get(url); } catch { return null; }
  const words = normTitle(term).split(' ').filter(w => w.length > 2);
  for (const p of d.query?.pages || []) {
    const info = p.imageinfo?.[0];
    if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime)) continue;
    const file = normTitle(p.title.replace(/^File:/, ''));
    if (!words.some(w => file.includes(w))) continue;
    return { page: p.title, thumb: info.thumburl || info.url };
  }
  return null;
}

export async function fandomSiteName(wiki) {
  try {
    const d = await get(`https://${wiki}.fandom.com/api.php?action=query&format=json&meta=siteinfo&siprop=general`);
    return d.query?.general?.sitename || null;
  } catch { return null; }
}
