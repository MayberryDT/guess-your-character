// End-to-end check for the card art: every picture loads through the real Worker,
// the one-screen game renders a card picture, and the info sheet credits it.
// Usage: node tools/art/e2e.mjs     (writes tools/art/e2e-report.json)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, readJson, slug } from './lib.mjs';
import { C } from '../../public/deck.js';

const PORT = 8798;
const CDP = 9339;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const report = { when: new Date().toISOString(), images: {}, flow: {}, console: [] };
const names = [...new Set(C.map(c => c.n))];

const waitFor = async (label, fn, ms = 40000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v; } catch {}
    await sleep(250);
  }
  throw new Error('timeout: ' + label);
};

// ---- Worker
const dev = spawn('npx', ['--no-install', 'wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local',
  '--persist-to', path.join(ROOT, '.wrangler/e2e-art')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
let devLog = '';
dev.stdout.on('data', d => { devLog += d; });
dev.stderr.on('data', d => { devLog += d; });

let chromium, ws, msgId = 0;
const pending = new Map();
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++msgId;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const evaluate = async (expression, sessionId) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (r.exceptionDetails) throw new Error('page error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
};

const cleanup = async () => {
  try { if (ws) ws.close(); } catch {}
  try { chromium?.kill('SIGKILL'); } catch {}
  try { dev.kill('SIGKILL'); } catch {}
};

try {
  await waitFor('worker', async () => (await fetch(BASE + '/')).ok);

  // ---- Every picture through the Worker
  const bad = [];
  let total = 0;
  for (const group of [...Array(Math.ceil(names.length / 50))].map((_, i) => names.slice(i * 50, i * 50 + 50))) {
    await Promise.all(group.map(async n => {
      const res = await fetch(`${BASE}/art/${slug(n)}.webp`);
      total++;
      const type = res.headers.get('content-type') || '';
      const size = (await res.arrayBuffer()).byteLength;
      if (res.status !== 200 || !type.includes('image/webp') || size < 500) bad.push({ card: n, status: res.status, type, size });
    }));
  }
  report.images = { checked: total, bad };
  console.log(`served ${total} pictures, ${bad.length} bad`);

  // ---- Browser
  chromium = spawn('chromium', ['--headless=new', '--hide-scrollbars', '--disable-gpu',
    `--remote-debugging-port=${CDP}`, '--user-data-dir=/tmp/art/chrome-e2e', '--window-size=1280,820', 'about:blank'],
    { stdio: 'ignore' });
  const wsUrl = await waitFor('cdp', async () => {
    const list = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json();
    return list.find(t => t.type === 'page' && t.webSocketDebuggerUrl)?.webSocketDebuggerUrl;
  });
  ws = new WebSocket(wsUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? reject(new Error(m.error.message)) : resolve(m.result);
      return;
    }
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
      report.console.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') report.console.push('exception: ' + m.params.exceptionDetails.text);
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/' });
  await waitFor('title', () => evaluate(`!!document.querySelector('[data-a="one"]')`));

  const click = async sel => {
    const ok = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error('missing ' + sel);
    await sleep(450);
  };

  // Title -> one screen -> setup -> deal
  await click('[data-a="one"]');
  await click('[data-a="setup"]');
  await click('[data-a="pick:0"]');
  await click('[data-a="start"]');
  await click('[data-a="reveal"]');
  await waitFor('card face', () => evaluate(`!!document.querySelector('.tag.pic img')`));
  const card = await evaluate(`(() => { const img = document.querySelector('.tag.pic img');
    return { src: img.getAttribute('src'), alt: img.alt, loaded: img.complete && img.naturalWidth > 0, w: img.naturalWidth, h: img.naturalHeight }; })()`);
  report.flow.card = card;
  await send('Page.captureScreenshot', { format: 'png' }).then(r => fs.writeFileSync('/tmp/art/e2e-card.png', Buffer.from(r.data, 'base64')));

  // Info sheet shows the credit and links to the source page
  await click('[data-a="sheet:info"]');
  const credit = await evaluate(`(() => { const p = [...document.querySelectorAll('.sheet p')].find(e => e.textContent.startsWith('Picture:'));
    if (!p) return null; const a = p.querySelector('a'); return { text: p.textContent.trim(), href: a?.href, target: a?.target, rel: a?.rel }; })()`);
  report.flow.credit = credit;
  await send('Page.captureScreenshot', { format: 'png' }).then(r => fs.writeFileSync('/tmp/art/e2e-credit.png', Buffer.from(r.data, 'base64')));
  await click('[data-a="sheet:info"]');

  // Every card picture decodes in the browser (in chunks, so memory stays sane)
  const chunkSize = 200;
  for (let i = 0; i < names.length; i += chunkSize) {
    const chunk = names.slice(i, i + chunkSize).map(n => '/art/' + slug(n) + '.webp');
    const failed = await evaluate(`(async () => {
      const urls = ${JSON.stringify(chunk)};
      const out = [];
      await Promise.all(urls.map(u => new Promise(done => {
        const img = new Image();
        img.onload = () => { if (!img.naturalWidth) out.push(u); done(); };
        img.onerror = () => { out.push(u); done(); };
        img.src = u;
      })));
      return out;
    })()`);
    if (failed.length) report.decodes = [...(report.decodes || []), ...failed];
  }
  report.decodes = report.decodes || [];
  console.log(`decoded ${names.length} pictures in the browser, ${report.decodes.length} failed`);

  report.console = report.console.filter(l => !/AudioContext|autoplay/i.test(l));
  fs.writeFileSync(path.join(ROOT, 'tools/art/e2e-report.json'), JSON.stringify(report, null, 1) + '\n');

  const ok = !report.images.bad.length && card.loaded && credit?.href && !report.decodes.length && !report.console.length;
  console.log(ok ? 'E2E PASSED' : 'E2E FAILED');
  if (!ok) console.log(JSON.stringify(report, null, 1).slice(0, 3000));
  await cleanup();
  process.exit(ok ? 0 : 1);
} catch (e) {
  console.error('E2E ERROR', e.message, devLog.slice(-1500));
  await cleanup();
  process.exit(1);
}
