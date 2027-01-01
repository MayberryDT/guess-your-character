// Contact sheets for eyeballing every card picture: node tools/art/sheet.mjs
// Writes tools/art/sheets/*.html plus a shot command list.
import fs from 'node:fs';
import path from 'node:path';
import { C } from '../../public/deck.js';
import { ROOT, readJson, slug } from './lib.mjs';

const PER_SHEET = 144;
const COLS = 8;
const OUT = path.join(ROOT, 'tools/art/sheets');
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));

const resolved = readJson('resolved.json', {});
const names = [...new Set(C.map(c => c.n))];
const world = new Map(C.map(c => [c.n, c.s]));
const sheets = [];
for (let i = 0; i < names.length; i += PER_SHEET) {
  const rows = names.slice(i, i + PER_SHEET).map(n => {
    const file = '../../public/art/' + slug(n) + '.webp';
    const credit = (resolved[n]?.credit || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return `<figure><img src="${file}" loading="eager"><figcaption><b>${n}</b><i>${world.get(n) || ''}</i><small>${credit}</small></figcaption></figure>`;
  });
  const html = `<!doctype html><meta charset="utf-8"><title>art ${i}</title><style>
  body{margin:0;background:#fff;font:12px/1.15 system-ui,sans-serif;display:grid;grid-template-columns:repeat(${COLS},1fr);gap:4px;padding:4px}
  figure{margin:0;border:1px solid #ccc;display:flex;flex-direction:column;align-items:center;padding:2px}
  img{width:100%;height:112px;object-fit:contain;background:#fafafa}
  figcaption{display:flex;flex-direction:column;align-items:center;width:100%;overflow:hidden}
  b{font-size:12px;text-align:center}b,i,small{display:block;max-width:100%;overflow-wrap:anywhere}
  i{color:#555;font-size:10px}small{color:#888;font-size:9px;text-align:center}
  </style><body>${rows.join('')}</body>`;
  const file = path.join(OUT, `sheet-${String(i / PER_SHEET).padStart(2, '0')}.html`);
  fs.writeFileSync(file, html);
  sheets.push(file);
}
fs.writeFileSync(path.join(OUT, 'shots.sh'),
  sheets.map(f => `chromium --headless=new --disable-gpu --hide-scrollbars --window-size=1600,3100 --screenshot=${f.replace('.html', '.png')} file://${f}`).join('\n') + '\n');
console.log(`wrote ${sheets.length} sheets for ${names.length} cards`);
