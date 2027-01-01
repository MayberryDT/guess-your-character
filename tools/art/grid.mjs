// Builds the visual grid of every card picture for a quick eyeball pass.
// Usage: node tools/art/grid.mjs
import fs from 'node:fs';
import path from 'node:path';
import { C, W } from '../../public/deck.js';
import { ROOT, readJson, slug } from './lib.mjs';

const resolved = readJson('resolved.json', {});
const out = path.join(ROOT, 'tools/art/grid.html');
const seen = new Set();
const sections = [];

for (let w = 0; w < W.length; w++) {
  const cards = C.filter(c => c.w === w && !seen.has(c.n) && seen.add(c.n));
  if (!cards.length) continue;
  const cells = cards.map(c => {
    const file = '../../public/art/' + slug(c.n) + '.webp';
    const credit = (resolved[c.n]?.credit || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return `<figure><a href="${file}" target="_blank" rel="noopener"><img src="${file}" alt="${c.n}" loading="lazy"></a><figcaption><b>${c.n}</b><small>${credit}</small></figcaption></figure>`;
  }).join('');
  sections.push(`<section><h2>${W[w][0]} <em>${cards.length}</em></h2><div class="grid">${cells}</div></section>`);
}

fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>Card pictures</title><style>
:root{color:var(--foreground);font:13px/1.2 var(--font-sans)}
body{margin:0;padding:0 8px}
h1{font-size:16px;margin:8px 0 4px}
h2{font-size:13px;margin:14px 0 6px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
h2 em{font-style:normal;opacity:.6}
.grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px}
figure{margin:0;display:flex;flex-direction:column;align-items:center;min-width:0}
img{width:100%;height:96px;object-fit:contain;border-radius:4px;background:color-mix(in srgb,var(--muted) 12%,transparent)}
img:hover{outline:2px solid var(--primary);outline-offset:1px}
a{display:contents}
b{font-size:11px;font-weight:600;text-align:center;line-height:1.1;overflow-wrap:anywhere;margin-top:2px}
small{font-size:9px;color:var(--muted);text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
</style><body><h1>Every card picture</h1>${sections.join('')}</body>`);
console.log('wrote', out, 'for', seen.size, 'cards');
