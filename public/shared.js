// Shared UI, mascot, picture store, animation, and earshot audio sprite engine.
import { C, EMO, match } from './deck.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const $ = q => document.querySelector(q);
export const mem = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v === '' || v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} }
};

export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const wait = ms => new Promise(r => setTimeout(r, calm ? 0 : ms));
export const vib = p => { try { if (unlocked && !calm && navigator.vibrate) navigator.vibrate(p); } catch {} };

// ---- Audio: earshot-rendered audio sprite with Web Audio unlock on first gesture + tiny fallback.
let ac = null, spriteBuf = null, spriteMap = null, spritePromise = null, unlocked = false;
let muted = mem.get('gyc-mute') === '1';
export const isMuted = () => muted;
export const setMuted = v => { muted = !!v; mem.set('gyc-mute', muted ? '1' : '0'); };

const ensureCtx = () => {
  if (!unlocked) return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ac ??= new AC();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  } catch { return null; }
};

const loadSprite = () => {
  if (spritePromise || !ac) return spritePromise;
  spritePromise = (async () => {
    try {
      const res = await fetch('sfx/sprite.json');
      if (!res.ok) { spritePromise = null; return; }
      const map = await res.json();
      const test = document.createElement('audio');
      const canWebm = test.canPlayType('audio/webm; codecs=opus') !== '';
      const ordered = [...(map.src || ['sprite.webm', 'sprite.mp3'])].sort((a, b) => {
        const aw = a.endsWith('.webm') ? (canWebm ? 0 : 2) : 1;
        const bw = b.endsWith('.webm') ? (canWebm ? 0 : 2) : 1;
        return aw - bw;
      });
      for (const f of ordered) {
        try {
          const bin = await fetch('sfx/' + f);
          if (!bin.ok) continue;
          const buf = await bin.arrayBuffer();
          spriteBuf = await ac.decodeAudioData(buf);
          spriteMap = map.sprite || null;
          if (spriteMap) return;
        } catch {}
      }
      spriteMap = null;
      spriteBuf = null;
      spritePromise = null;
    } catch {
      spriteMap = null;
      spriteBuf = null;
      spritePromise = null;
    }
  })();
  return spritePromise;
};

export const unlockAudio = () => {
  if (!unlocked) {
    unlocked = true;
    ensureCtx();
    loadSprite();
  } else {
    ensureCtx();
  }
};
for (const ev of ['pointerdown', 'keydown']) {
  addEventListener(ev, unlockAudio, { once: true, capture: true, passive: true });
}

const playCue = (name, { jitter = 0.06, gain = 0.9, rate = 1 } = {}) => {
  if (muted) return false;
  const ctx = ensureCtx();
  if (!ctx || !spriteBuf || !spriteMap?.[name]) return false;
  try {
    const [msStart, msDur] = spriteMap[name];
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = spriteBuf;
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
    g.gain.value = gain;
    src.connect(g).connect(ctx.destination);
    src.start(ctx.currentTime, msStart / 1000, Math.max(0.03, msDur / 1000));
    return true;
  } catch { return false; }
};

const tone = (f, t = 0, d = 0.15, type = 'square', to = f, v = 0.08) => {
  if (muted) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  try {
    const o = ctx.createOscillator(), g = ctx.createGain(), n = ctx.currentTime + t;
    o.type = type;
    o.frequency.setValueAtTime(f, n);
    o.frequency.exponentialRampToValueAtTime(to, n + d);
    g.gain.setValueAtTime(v, n);
    g.gain.exponentialRampToValueAtTime(0.001, n + d);
    o.connect(g).connect(ctx.destination);
    o.start(n);
    o.stop(n + d);
  } catch {}
};

export const snd = {
  tap: () => { vib(8); if (!playCue('tap', { jitter: 0.08, gain: 0.7 })) tone(520, 0, 0.06, 'triangle', 760); },
  slap: () => { vib(14); if (!playCue('slap', { jitter: 0.09, gain: 0.95 })) { tone(170, 0, 0.14, 'triangle', 48, 0.25); tone(900, 0, 0.03); } },
  flick: () => { if (!playCue('flick', { jitter: 0.07, gain: 0.9 })) tone(320, 0, 0.14, 'sine', 160, 0.09); },
  flip: () => { if (!playCue('flip', { jitter: 0.06, gain: 0.9 })) tone(330, 0, 0.2, 'triangle', 520, 0.08); },
  shuffle: () => { if (!playCue('shuffle', { jitter: 0.04, gain: 0.85 })) tone(420, 0, 0.18, 'triangle', 600, 0.06); },
  curtain: () => { if (!playCue('curtain', { jitter: 0.05, gain: 0.8 })) tone(140, 0, 0.36, 'sine', 420, 0.08); },
  join: () => { vib(12); if (!playCue('join', { jitter: 0.08, gain: 0.85 })) tone(460, 0, 0.12, 'sine', 700, 0.08); },
  honk: () => {
    vib([10, 20, 14]);
    const hit = playCue('honk', { jitter: 0.08, gain: 0.85 });
    playCue('bell', { jitter: 0.1, gain: 0.45 });
    if (!hit) { tone(300, 0, 0.11, 'sawtooth', 340); tone(230, 0.13, 0.18, 'sawtooth', 210); }
  },
  boing: () => { if (!playCue('boing', { jitter: 0.08, gain: 0.8 })) tone(240, 0, 0.28, 'sine', 420, 0.09); },
  roll: () => { vib(18); if (!playCue('roll', { jitter: 0.03, gain: 0.7 })) { for (let i = 0; i < 8; i++) tone(130, i * 0.05, 0.035, 'triangle', 100, 0.09); } },
  y: () => { if (!playCue('win2', { jitter: 0.03, gain: 0.8 })) { tone(523, 0, 0.1); tone(784, 0.1, 0.2); } },
  n: () => { if (!playCue('wrong', { jitter: 0.02, gain: 0.85 })) { tone(220, 0, 0.14, 'sawtooth'); tone(150, 0.14, 0.28, 'sawtooth', 110); } },
  win: (place = 1, last = false) => {
    vib([18, 30, 35]);
    if (place === 1) {
      playCue('pop', { jitter: 0.06, gain: 0.75 });
      if (!playCue('win1', { jitter: 0.015, gain: 0.95 })) { [523, 523, 523, 698, 880].forEach((f, i) => tone(f, 0.08 + i * 0.12, i > 3 ? 0.5 : 0.12)); }
    } else if (last) {
      if (!playCue('win_last', { jitter: 0.04, gain: 0.9 })) tone(260, 0, 0.22, 'triangle', 180, 0.1);
    } else {
      if (!playCue('win2', { jitter: 0.03, gain: 0.9 })) { tone(523, 0, 0.1); tone(659, 0.1, 0.14); tone(784, 0.22, 0.24); }
    }
  },
  sad: () => {
    vib([30, 40, 50]);
    if (!playCue('wrong', { jitter: 0.015, gain: 0.95 })) [392, 370, 349, 294].forEach((f, i) => tone(f, i * 0.3, i > 2 ? 0.7 : 0.28, 'sawtooth', i > 2 ? 270 : f * 0.97, 0.07));
  }
};

// ---- Motion & juicy feedback helpers
export const move = (el, fr, ms, o = {}) => (el && !calm ? el.animate(fr, { duration: ms, easing: 'ease-out', ...o }) : null);
export const shake = (el = $('.dock')) => move(el, [0, -12, 12, -8, 8, 0].map(x => ({ transform: `translateX(${x}px)` })), 340);
export const bump = () => move($('#app'), [{ transform: 'translateY(0)' }, { transform: 'translateY(3px)' }, { transform: 'translateY(-1px)' }, { transform: 'translateY(0)' }], 120);
export const flashBad = () => move($('#tint'), [{ opacity: 0 }, { opacity: 0.95, offset: 0.2 }, { opacity: 0 }], 560);

export const stamp = (t, cls = '', bg = '#fff') => {
  const b = document.createElement('b');
  b.textContent = t;
  b.className = cls;
  b.style.color = bg;
  $('#fx').append(b);
  if (calm) b.style.transform = 'translate(-50%,-50%)';
  move(b, [
    { transform: 'translate(-50%,-50%) scale(3) rotate(14deg)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(.9) rotate(-9deg)', opacity: 1, offset: 0.2 },
    { transform: 'translate(-50%,-50%) scale(1) rotate(-7deg)', opacity: 1, offset: 0.75 },
    { transform: 'translate(-50%,-110%) scale(.7) rotate(-7deg)', opacity: 0 }
  ], 1000);
  setTimeout(() => b.remove(), 980);
};

export const boing = (el = $('.head')) => {
  if (!el) return;
  el.classList.add('honking');
  move(el.querySelector('.bob') || el, [
    { transform: 'scale(1)' },
    { transform: 'scale(1.14,.82) translateY(6%)' },
    { transform: 'scale(.93,1.1)' },
    { transform: 'scale(1)' }
  ], 430);
  setTimeout(() => el.classList.remove('honking'), 450);
};

const puff = tag => {
  if (calm || !tag?.parentElement) return;
  const d = document.createElement('div');
  d.className = 'dust';
  tag.parentElement.append(d);
  setTimeout(() => d.remove(), 440);
};

export const slap = (el, d = 0) => {
  if (!el) return;
  move(el, [
    { transform: 'translateY(-130cqi) rotate(-50deg)' },
    { transform: 'translateY(0) scale(1.12,.86)', offset: 0.6 },
    { transform: 'scale(.96,1.06)', offset: 0.8 },
    { transform: 'none' }
  ], 580, { delay: d, fill: 'backwards' });
  const t = calm ? 0 : d + 320;
  setTimeout(() => {
    if (!el.isConnected) return;
    snd.slap();
    bump();
    puff(el);
  }, t);
};

export const flick = el => {
  if (!el) return;
  snd.flick();
  return move(el, [
    { transform: 'none', opacity: 1 },
    { transform: 'translate(140cqi,-40cqi) rotate(42deg)', opacity: 0 }
  ], 300);
};

export const launch = el => {
  if (!el) return;
  snd.flick();
  return move(el, [
    { transform: 'scale(1)', opacity: 1 },
    { transform: 'translateY(-120vh) rotate(-14deg) scale(.8)', opacity: 0 }
  ], 380);
};

export const flip = (el, d = 0) => move(el, [
  { transform: 'perspective(600px) rotateY(900deg) scale(.5)' },
  { transform: 'perspective(600px) rotateY(0) scale(1.15)', offset: 0.8 },
  { transform: 'perspective(600px) rotateY(0) scale(1)' }
], 860, { delay: d, fill: 'backwards' });

export const party = (originEl = null, accent = null) => {
  if (calm) return;
  const c = $('#conf');
  if (!c) return;
  const x = c.getContext('2d');
  const w = c.width = innerWidth;
  const h = c.height = innerHeight;
  const rect = originEl?.getBoundingClientRect?.();
  const ox = rect ? rect.left + rect.width / 2 : null;
  const oy = rect ? rect.top + rect.height * 0.42 : h * 0.72;
  const baseCol = ['#d92b3f', '#159a9c', '#fff3b0', '#2b1033', '#3fae57'];
  const col = accent ? [accent, accent, '#fff3b0', '#fff', '#2b1033'] : baseCol;
  const p = Array.from({ length: rect ? 120 : 140 }, (_, i) => {
    const dir = ox != null ? Math.random() * Math.PI * 2 : null;
    const spd = 4 + Math.random() * 11;
    return {
      x: ox ?? (i % 2 ? 0 : w),
      y: oy,
      a: dir != null ? Math.cos(dir) * spd : (i % 2 ? 1 : -1) * (3 + Math.random() * w / 70),
      b: dir != null ? Math.sin(dir) * spd - 6 : -9 - Math.random() * h / 42,
      r: Math.random() * 6,
      c: col[i % col.length],
      s: 7 + Math.random() * 9
    };
  });
  const t0 = performance.now();
  const f = t => {
    x.clearRect(0, 0, w, h);
    if (t - t0 > 3800) return;
    for (const k of p) {
      k.x += k.a;
      k.y += k.b;
      k.b += 0.42;
      k.a *= 0.985;
      if (k.b > 4.2) k.b = 4.2;
      k.r += 0.15;
      x.save();
      x.translate(k.x, k.y);
      x.rotate(k.r);
      x.fillStyle = k.c;
      x.fillRect(-k.s / 2, -k.s / 2 * Math.cos(k.r), k.s, k.s * Math.cos(k.r));
      x.restore();
    }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
};

export const toast = t => {
  const b = $('#toast');
  if (!b) return;
  b.textContent = t;
  b.hidden = false;
  move(b, [{ transform: 'translate(-50%,-80px)' }, { transform: 'translate(-50%,0)' }], 280);
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { b.hidden = true; }, 4000);
};

// ---- Jester mascot & cards
export const HAT = ['#d92b3f', '#00757a', '#7a3fb0', '#c25a14', '#2f8545', '#2f66c4', '#c43c86', '#6b4a3a'];
const TILTS = [-2.5, 1.8, -1.2, 2.4, -2.1, 1.4, -1.6, 2.1];
const CROWN = `<svg class="crown" viewBox="0 0 80 44" aria-hidden="true"><path d="M6 38 4 12 22 25 40 4 58 25 76 12 74 38Z" fill="#ffd94a" stroke="#2b1033" stroke-width="5" stroke-linejoin="round"/><circle cx="40" cy="8" r="4.5" fill="#d92b3f" stroke="#2b1033" stroke-width="3"/><circle cx="6" cy="12" r="4" fill="#fff3b0" stroke="#2b1033" stroke-width="3"/><circle cx="74" cy="12" r="4" fill="#fff3b0" stroke="#2b1033" stroke-width="3"/></svg>`;

const eyesSvg = face => {
  if (face === 'happy') {
    return `<g class="eye" fill="none" stroke="#2b1033" stroke-width="6" stroke-linecap="round"><path d="M137 308Q157 282 177 308"/><path d="M223 308Q243 282 263 308"/></g>`;
  }
  if (face === 'dizzy') {
    return `<g class="eye" fill="none" stroke="#2b1033" stroke-width="6" stroke-linecap="round"><path d="M144 294 170 318M170 294 144 318"/><path d="M230 294 256 318M256 294 230 318"/></g>`;
  }
  return `<g class="eye"><g fill="#fff" stroke="#2b1033" stroke-width="4"><ellipse cx="157" cy="306" rx="23" ry="26"/><ellipse cx="243" cy="306" rx="23" ry="26"/></g><g class="pup" fill="#2b1033"><circle cx="160" cy="294" r="10"/><circle cx="240" cy="294" r="10"/></g></g>`;
};

const mouthSvg = face => {
  if (face === 'dizzy') {
    return `<path d="M155 374Q200 342 245 374" fill="none" stroke="#2b1033" stroke-width="6" stroke-linecap="round"/>`;
  }
  if (face === 'happy') {
    return `<path d="M140 346Q200 408 260 346Z" fill="#fff" stroke="#2b1033" stroke-width="5" stroke-linejoin="round"/>`;
  }
  return `<path d="M145 348Q200 400 255 348Q200 366 145 348Z" fill="#fff" stroke="#2b1033" stroke-width="5" stroke-linejoin="round"/>`;
};

export const head = (p, inner, opts = {}) => {
  const { cls = '', hide = false, id = '', action = 'honk', extraCls = '', plate = '', ariaLabel = '', face = 'normal', crown = false, style = '' } = opts;
  const tilt = TILTS[Math.abs(p) % TILTS.length];
  const attrs = `${id ? ` data-id="${esc(id)}"` : ''} data-a="${esc(action)}"${ariaLabel ? ` role="button" tabindex="0" aria-label="${esc(ariaLabel)}"` : ''}${style ? ` style="${style}"` : ''}`;
  const faceAttr = face !== 'normal' ? ` data-face="${face}"` : '';
  return `<div class="head${extraCls ? ' ' + extraCls : ''}${face === 'dizzy' ? ' dizzy' : ''}"${faceAttr}${attrs}>${plate}<div class="bob" style="--k:${p & 7}">${crown ? CROWN : ''}<svg viewBox="0 0 400 450" aria-hidden="true"><g stroke="#2b1033" stroke-width="5" stroke-linejoin="round">
<path d="M70 450 95 395 130 425 165 392 200 428 235 392 270 425 305 395 330 450Z" fill="${HAT[p ^ 1]}"/>
<path d="M95 270C70 190 75 120 28 92 100 50 165 90 180 190Z" fill="${HAT[p]}"/><path d="M305 270C330 190 325 120 372 92 300 50 235 90 220 190Z" fill="${HAT[p]}"/>
<path d="M120 230C130 130 165 90 200 30 235 90 270 130 280 230Z" fill="#2b1033"/>
${[[28, 98], [372, 98], [200, 30]].map(b => `<g class="bell"><circle cx="${b[0]}" cy="${b[1]}" r="18" fill="#fff3b0"/><path d="M${b[0] - 8} ${b[1] + 6}h16" fill="none"/></g>`).join('')}
<path d="M88 250C80 360 130 410 200 410S320 360 312 250Z" fill="#f7c9a0"/></g>
<path d="M270 262C280 350 235 398 190 407 270 420 318 360 310 262Z" fill="#e5a679"/>
<path d="M84 232H316V262H84Z" fill="${HAT[p ^ 1]}" stroke="#2b1033" stroke-width="5"/>
${eyesSvg(face)}
${mouthSvg(face)}<circle cx="118" cy="342" r="12" fill="#ef8f7c"/><circle cx="282" cy="342" r="12" fill="#ef8f7c"/>
${hide ? `<g fill="#fff" stroke="#2b1033" stroke-width="5" stroke-linejoin="round"><path d="M118 420C90 380 98 310 120 280 126 268 140 272 141 284 145 264 164 264 165 282 172 268 190 272 188 292 192 330 180 380 160 420Z"/><path d="M282 420C310 380 302 310 280 280 274 268 260 272 259 284 255 264 236 264 235 282 228 268 210 272 212 292 208 330 220 380 240 420Z"/></g>` : ''}
<g class="nose"><circle cx="200" cy="333" r="15" fill="#d92b3f" stroke="#2b1033" stroke-width="4"/><circle cx="195" cy="328" r="4" fill="#fff"/></g></svg><div class="tag ${cls}" style="--tilt:${tilt}deg">${inner}</div></div></div>`;
};

export const big = t => `<span class="big">${esc(t)}</span>`;
export const emo = n => (Object.hasOwn(EMO, n) ? EMO[n] : '');
export const cardHead = (p, name, src, imgUrl, opts = {}) => {
  const e = !imgUrl ? emo(name) : '';
  const cls = (name.length > 13 ? 'long ' : '') + (imgUrl || e ? 'pic' : '');
  return head(p, `${imgUrl ? `<img src="${esc(imgUrl)}" alt="${esc(name)}">` : e ? `<span class="emo" aria-hidden="true">${e}</span>` : ''}${big(name)}${src ? `<span class="small">${esc(src)}</span>` : ''}`, { ...opts, cls });
};

// ---- Pictures (16 public-domain bundled portraits + local IndexedDB store)
export const ART = {
  'dracula': 'Holloway, 1919 book cover',
  "frankenstein's monster": 'Theodor von Holst, 1831 (detail)',
  'medusa': 'Caravaggio, about 1598',
  'zeus': 'Jean-Auguste-Dominique Ingres, 1811 (detail)',
  'robin hood': 'Unknown artist, about 1475',
  'king arthur': 'Charles Ernest Butler, 1903',
  'merlin': 'Howard Pyle, 1903',
  'cinderella': 'Carl Offterdinger, 1800s',
  'humpty dumpty': 'John Tenniel, 1871 (detail)',
  'peter pan': 'F. D. Bedford, 1911 (detail)',
  'captain hook': 'F. D. Bedford, 1911',
  'pinocchio': 'Enrico Mazzanti, 1883',
  'the cheshire cat': 'John Tenniel, 1865 (detail)',
  'the mad hatter': 'John Tenniel, 1865',
  'santa claus': 'Thomas Nast, 1881',
  'sun wukong': 'Tsukioka Yoshitoshi, 1889'
};
export const picKey = n => n.trim().toLowerCase();
export const pics = Object.create(null);
export const pic = n => {
  const k = picKey(n);
  return pics[k] || (Object.hasOwn(ART, k) ? 'art/' + k.replace(/[^a-z]+/g, '-') + '.jpg' : '');
};

const store = new Promise((y, n) => {
  try {
    const q = indexedDB.open('guesschar', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('pics');
    q.onsuccess = () => y(q.result);
    q.onerror = () => n(q.error);
  } catch (e) { n(e); }
});
store.catch(() => {});

const tx = async f => {
  const t = (await store).transaction('pics', 'readwrite');
  f(t.objectStore('pics'));
  return new Promise((y, n) => { t.oncomplete = y; t.onerror = t.onabort = () => n(t.error); });
};

export const keepPic = async (k, d) => {
  if (d) pics[k] = d;
  else delete pics[k];
  try { await tx(o => (d ? o.put(d, k) : o.delete(k))); return true; } catch { return false; }
};

export const loadPics = async onLoaded => {
  try {
    const o = (await store).transaction('pics').objectStore('pics');
    await new Promise((y, n) => {
      const q = o.openCursor();
      q.onerror = n;
      q.onsuccess = () => {
        const c = q.result;
        if (c) { pics[c.key] ??= c.value; c.continue(); } else y();
      };
    });
  } catch {}
  if (Object.keys(pics).length && onLoaded) onLoaded();
};

export const shrink = async f => {
  const u = URL.createObjectURL(f);
  try {
    const i = new Image();
    i.src = u;
    await i.decode();
    const z = Math.min(1, 520 / Math.max(i.naturalWidth, i.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, i.naturalWidth * z);
    c.height = Math.max(1, i.naturalHeight * z);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(u);
  }
};

export const missingPics = () => C.filter(c => !pic(c.n));
let adding = false;
export let bulkNote = '';
export const clearBulkNote = () => { bulkNote = ''; };
export const bulkImport = async (fs, onDone) => {
  const say = t => { const m = $('#bulkmsg'); if (m) m.textContent = t; };
  fs = fs.filter(f => f.type.startsWith('image/'));
  if (adding) return;
  if (!fs.length) return say('No pictures in there. Try PNG, JPG, GIF or WebP files.');
  adding = true;
  let ok = 0, sv = true;
  const no = [], bad = [];
  for (const [i, f] of fs.entries()) {
    say(`Adding ${i + 1} of ${fs.length}...`);
    const c = match(f.name);
    if (!c) { no.push(f.name); continue; }
    try { sv = (await keepPic(picKey(c.n), await shrink(f))) && sv; ok++; } catch { bad.push(f.name); }
  }
  adding = false;
  const few = a => a.slice(0, 12).join(', ') + (a.length > 12 ? ` and ${a.length - 12} more` : '');
  bulkNote = `Added ${ok} ${ok === 1 ? 'picture' : 'pictures'}.`
    + (no.length ? ` No character matched: ${few(no)}.` : '')
    + (bad.length ? ` Could not open: ${few(bad)}.` : '')
    + (sv ? '' : ' This browser would not save them, so they only last until you close the page.');
  if (ok) { snd.win(2); party(); } else snd.n();
  onDone?.();
};

export const findPicUrl = n => {
  const c = C.find(c => c.n.toLowerCase() === n.trim().toLowerCase());
  return 'https://www.google.com/search?udm=2&q=' + encodeURIComponent(n + (c ? ' ' + c.s.split(',')[0] + (c.w === 0 ? ' League of Legends' : '') : '') + ' character');
};

// ---- Small markup helpers
export const B = (a, t, c = '', x = '') => `<button id="b-${a.replace(/\W/g, '-')}" data-a="${esc(a)}" class="${c}" ${x}>${t}</button>`;
export const P = (a, t, on) => `<button id="b-${a.replace(/\W/g, '-')}" data-a="${esc(a)}" aria-pressed="${!!on}" class="${on ? 'on' : ''}">${t}</button>`;
export const scene = h => `<div class="scene">${h}</div>`;
export const dock = h => `<div class="dock">${h}</div>`;
export const rib = t => (t ? `<div class="rib">${esc(t)}</div>` : '');
export const sheet = h => `<div class="sheet" role="dialog">${B('sheet:', 'Close', 'x')}${h}</div>`;
export const tools = (...x) => `<div class="r4">${x.join('')}${B('mute', muted ? 'Sound on' : 'Sound off', 'plain')}</div>`;
export const word2 = t => t.split(' ').map((w, j) => `<span>${[...w].map((c, i) => `<i style="--i:${i + j * 5}">${c}</i>`).join('')}</span>`).join(' ');

export const rulesHtml = `<ol class="rules"><li>You see everybody's character <b>except your own</b>.</li><li>Go left to right, starting with whoever asks first. That moves along one person each round.</li><li>On your turn, ask <b>one</b> yes or no question <b>or</b> make <b>one</b> guess. Not both.</li><li>Keep going until everyone gets theirs. First to guess scores the most, but everyone who gets it scores.</li><li>Stuck? Ask for hints before you look anything up. Friends can tap your jester for facts to hint with.</li><li>Not sure of an answer? Say so. A wrong yes ruins a round.</li><li>If someone would never know their card, swap it before you start.</li></ol>`;
export const bulkSheet = () => sheet(`<h2>Add lots of pictures</h2><p>Name each picture after its character, like Jinx.png or Goku.jpg, then pick them all at once. They stay in your browser. When one comes up in an online game, a small copy is shared with that room, then deleted after the round.</p><div class="row">${B('files', 'Choose pictures', 'go')}${'webkitdirectory' in document.createElement('input') && matchMedia('(pointer:fine)').matches ? B('dir', 'Choose a folder', 't') : ''}</div><p id="bulkmsg" role="status">${esc(bulkNote)}</p><p><b>${C.length - missingPics().length} of ${C.length}</b> characters have a picture.</p>${missingPics().length ? `<div class="row">${B('names', 'Copy the names still missing')}</div>` : ''}`);
