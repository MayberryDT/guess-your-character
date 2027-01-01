// Unified one-screen pass-and-play & host mode (replaces standalone duplicate one.html).
import { C, T, W, from, OURS } from './deck.js';
import {
  $, esc, mem, HAT, head, big, emo, cardHead, pic, pics, picKey, artCredit, keepPic, ART,
  snd, move, shake, stamp, boing, slap, flip, party,
  B, P, scene, dock, rib, sheet, tools, word2, findPicUrl, bulkSheet, clearBulkNote
} from './shared.js';

const ALLW = W.map((_, i) => i).filter(i => i !== OURS);
const DEF = [1, 2, 3, 4, 5, 6, 7, 8].map(i => 'Player ' + i);
const fresh = () => ({
  screen: 'home', n: 2, host: '', hosted: false, pick: false, thread: true, deep: false,
  worlds: [...ALLW], names: Array(8).fill(''), score: Array(8).fill(0), picks: Array(8).fill(''),
  round: 1, order: [], ended: false, cat: '', peek: 0, turn: 0, draft: '', check: -1,
  sheet: '', dealt: [], th: ''
});

let O = fresh(), onExit = () => {}, onCurtain = fn => fn(), onDraw = () => {};
const save = () => mem.set('gyc-one', JSON.stringify({ ...O, sheet: '' }));
const load = () => {
  try {
    const d = JSON.parse(mem.get('gyc-one') || 'null');
    if (d && Array.isArray(d.names)) {
      O = { ...fresh(), ...d, sheet: '' };
      if (!O.worlds?.length) O.worlds = [...ALLW];
      if (['see', 'peeked'].includes(O.screen)) O.screen = 'cover';
      if (O.hosted && ['hcat', 'hpick'].includes(O.screen)) O.screen = 'hcover';
    }
  } catch {}
};

const seats = () => Array.from({ length: O.n }, (_, i) => i);
const raw = p => O.names[p] || DEF[p];
const nm = p => esc(raw(p));
const hnm = () => esc(O.host || 'Host');
const solved = p => O.order.includes(p);
const open = () => seats().filter(p => !solved(p));
const nextOpen = p => { for (let i = 1; i <= O.n; i++) { const q = (p + i) % O.n; if (!solved(q)) return q; } return p; };
const place = p => ['1st', '2nd', '3rd'][O.order.indexOf(p)] || O.order.indexOf(p) + 1 + 'th';
const all = () => (O.n > 2 ? 'You all ' : 'You both ');
const firstScreen = () => (O.n > 2 ? 'turn' : 'play');
const inDeck = n => C.find(c => c.n.toLowerCase() === n.trim().toLowerCase());
const who = p => (O.hosted || O.pick) ? (O.picks[p] ? { ...(inDeck(O.picks[p]) || { s: '', g: '' }), n: O.picks[p] } : null) : (O.dealt[p] || null);
const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;

const dealOne = () => {
  const pool = C.filter(c => O.worlds.includes(c.w) && (O.deep || !c.d));
  const usePool = pool.length >= O.n ? pool : C.filter(c => c.w !== OURS);
  let pickPool = usePool, th = '';
  if (O.thread) {
    const ks = Object.keys(T).filter(k => usePool.filter(c => c.g.includes(k)).length >= O.n + 1);
    const ws = O.worlds.length > 1 ? O.worlds.filter(w => usePool.filter(c => c.w === w).length >= O.n + 1) : [];
    if (ws.length && rnd(4) === 0) {
      const w = ws[rnd(ws.length)];
      pickPool = usePool.filter(c => c.w === w);
      th = from(w);
    } else if (ks.length) {
      const k = ks[rnd(ks.length)];
      pickPool = usePool.filter(c => c.g.includes(k));
      th = T[k][0];
    }
  }
  const got = [];
  for (let i = 0; i < O.n; i++) {
    const avail = pickPool.filter(c => !got.includes(c));
    got.push((avail.length ? avail : usePool.filter(c => !got.includes(c)))[rnd((avail.length ? avail : usePool.filter(c => !got.includes(c))).length)]);
  }
  O.dealt = got.map(c => ({ n: c.n, s: c.s, g: c.g, w: c.w }));
  O.th = th;
};

const resetRound = () => {
  O.order = [];
  O.ended = false;
  O.draft = '';
  O.sheet = '';
  O.peek = 0;
  O.turn = (O.round - 1) % O.n;
  O.picks = Array(8).fill('');
  O.cat = '';
  if (!O.hosted && !O.pick) dealOne();
  O.screen = O.hosted ? 'hcover' : (O.pick || O.n === 2 ? 'cover' : 'turn');
};

const themeIdeas = () => [...Object.values(T).map(t => all() + t[0]), ...W.filter((_, i) => i !== OURS).map((_, i) => all() + from(i))];
const themePool = t => {
  t = (t || '').replace(/^you (all|both) /i, '').toLowerCase();
  const k = Object.keys(T).find(x => T[x][0].toLowerCase() === t);
  const w = W.findIndex((_, i) => i !== OURS && t === from(i).toLowerCase());
  return C.filter(c => c.w !== OURS && (k ? c.g.includes(k) : w < 0 || c.w === w));
};

const plBadge = p => `<div class="pl ${O.screen === 'play' && O.turn === p ? 'up' : ''}" style="background:${HAT[p]}"><span>${nm(p)}</span><b>${O.score[p]}</b></div>`;
const hud = () => {
  const sub = O.hosted ? 'Host: ' + hnm() : '';
  return O.n > 2
    ? `<div class="hud many"><div class="mid">Round ${O.round}${sub ? ', ' + sub.toLowerCase() : ''}</div>${seats().map(plBadge).join('')}</div>`
    : `<div class="hud">${plBadge(0)}<div class="mid">Round ${O.round}${sub ? '<br>' + sub : ''}</div>${plBadge(1)}</div>`;
};
const oneRib = () => O.hosted
  ? rib(O.cat.trim())
  : (O.thread && O.th ? rib((O.pick && O.screen !== 'play' && O.screen !== 'turn' ? `Pick someone so ${all().toLowerCase()}` : all()) + O.th) : '');
const backHead = (p, hide = false) => head(p, big('?'), { cls: 'back', hide });
const faceHead = p => {
  const c = who(p);
  if (!c) return backHead(p);
  return cardHead(p, c.n, c.s, pic(c.n), { face: solved(p) ? 'happy' : 'normal', crown: solved(p) });
};
const mini = (p, vis) => {
  const c = vis && who(p), i = c && pic(c.n), e = c && !i && emo(c.n);
  return `<div class="mini" style="--c:${HAT[p]}"><b>${nm(p)}${solved(p) ? ', ' + place(p) : ''}</b>${i ? `<img src="${esc(i)}" alt="">` : e ? `<div class="emo">${e}</div>` : ''}<span>${c ? esc(c.n) : '?'}</span></div>`;
};
const cards = vis => (O.n > 2 ? `<div class="minis">${seats().map(p => mini(p, vis(p))).join('')}</div>` : `<div class="scene pair">${seats().map(p => (vis(p) ? faceHead(p) : backHead(p))).join('')}</div>`);
const people = (max, lab) => `<div class="step">${B('less', 'Fewer', '', O.n < 3 ? 'disabled' : '')}<h3>${O.n} ${lab}</h3>${B('more', 'More', '', O.n >= max ? 'disabled' : '')}</div><div class="names">${seats().map(p => `<label>${DEF[p]}<input id="n${p}" maxlength="16" placeholder="${DEF[p]}" value="${esc(O.names[p])}"></label>`).join('')}</div>`;
const infoSheet = (n, c) => sheet(`${c ? `<h2>${esc(c.n)}</h2>${c.s ? `<ul class="facts"><li>${esc('From ' + W[c.w][0] + ': ' + c.s)}</li>${[...c.g].map(k => `<li>${T[k][1]}</li>`).join('')}</ul>` : ''}` : ''}<h3>${n && pic(n) ? 'Change their picture' : 'Add their picture'}</h3><p>Find one, copy the image, then press Ctrl+V or Cmd+V here. On a phone, save it and choose a file.</p><div class="row">${n ? `<a class="btn t" href="${findPicUrl(n)}" target="_blank" rel="noopener">Find a picture</a>` : ''}${B('file', 'Choose a file')}${n && pics[picKey(n)] ? B('nopic', 'Remove', 'plain') : ''}</div><p id="picmsg" role="status"></p>${n && !pics[picKey(n)] && artCredit(n) ? `<p style="font-size:14px">Picture: <a href="${esc(artCredit(n)[1])}" target="_blank" rel="noopener">${esc(artCredit(n)[0])}</a></p>` : ''}`);
const choose = (o, lock = 'lock', txt = 'Slap it on their head') => oneRib() + scene(O.draft.trim() ? cardHead(o, O.draft, '', pic(O.draft)) : backHead(o)) + dock(`<h2>Who is ${nm(o)}?</h2><div class="q"><input id="pickin" maxlength="40" autocomplete="off" aria-label="Character" placeholder="Type any character" value="${esc(O.draft)}">${B('rand', 'Suggest', 't')}</div><div class="r2">${B('sheet:info', 'Add picture', 's')}${B(lock, txt, 'go')}</div>${tools(lock === 'hlock' ? B('hback', 'Back', 'plain') : B('quit', 'Leave', 'plain'))}`) + (O.sheet === 'info' ? infoSheet(O.draft.trim(), null) : '');

export const oneTarget = () => (O.screen === 'hpick' || (O.pick && O.screen === 'see'))
  ? O.draft
  : O.screen === 'see' ? who((O.peek + 1) % O.n)?.n
    : O.screen === 'peeked' || (O.screen === 'play' && O.n > 2) ? who(O.turn)?.n : '';

export const oneView = () => {
  const s = O.screen;
  if (s === 'home') return `<h1 class="ttl" aria-label="One screen">${word2('One screen')}</h1>` + scene(head(0, big('Who am I?'))) + dock(`<div class="r2">${B('setup', 'Deal or pick', 'go')}${B('trio', 'With a host', 't')}</div>${B('exit', 'Back to title', 's')}${tools(B('sheet:bulk', 'Add pictures', 'plain'))}`) + (O.sheet === 'bulk' ? bulkSheet() : '');
  if (s === 'setup') return `<div class="set"><h2>Set the stage</h2>${people(8, 'players')}<div class="r2">${P('pick:0', 'Deal from the deck', !O.pick)}${P('pick:1', 'Pick for each other', O.pick)}</div>${O.pick ? '' : `<div class="chips">${W.map((w, i) => (i === OURS ? '' : P('w:' + i, w[0], O.worlds.includes(i)))).join('')}</div>`}<div><h3 class="lab">Twists</h3><div class="chips">${P('thread', 'Shared theme', O.thread)}${P('deep', 'Obscure ones', O.deep)}</div></div></div>` + dock(`${B('start', 'Curtain up', 'go')}<div class="r4">${B('quit', 'Back', 'plain')}</div>`);
  if (s === 'trio') return `<div class="set"><h2>Play with a host</h2><p style="text-align:center">The host picks what the characters share, who they are and their pictures. Everyone else guesses.</p><label>Host's name<input id="hn" maxlength="16" placeholder="Host" value="${esc(O.host)}"></label>${people(7, 'guessers')}</div>` + dock(`${B('hgo', 'Start', 'go')}<div class="r4">${B('quit', 'Back', 'plain')}</div>`);
  if (s === 'hcover') return hud() + scene(backHead(0, true)) + dock(`<h2>${hnm()}, take the screen</h2><p>Everyone else, look away while the host sets up.</p>${B('hostin', "I'm the host", 'go')}<div class="r4">${B('quit', 'Leave', 'plain')}</div>`);
  if (s === 'hcat') return hud() + scene(head(0, `<span class="big" id="catc">${esc(O.cat || 'What do they share?')}</span>`, { cls: 'long' })) + dock(`<h2>What do all the characters have in common?</h2><div class="q"><input id="cat" maxlength="60" autocomplete="off" aria-label="Shared category" placeholder="${all()}can't swim" value="${esc(O.cat)}">${B('catidea', 'Ideas', 't')}</div>${B('catnext', 'Next, pick characters', 'go')}<div class="r4">${B('quit', 'Leave', 'plain')}</div>`);
  if (s === 'hpick') return hud() + choose(O.peek, 'hlock', O.peek < O.n - 1 ? `Next (${O.peek + 1} of ${O.n})` : 'Start round');
  if (s === 'cover') {
    const p = O.peek, o = (p + 1) % O.n;
    return hud() + oneRib() + scene(backHead(o, true)) + dock(`<h2>${O.n > 2 ? 'Everyone else' : nm(o)}, no peeking!</h2><p>${nm(p)}, take the screen. ${O.pick ? `You choose ${nm(o)}'s character.` : `You're about to see ${nm(o)}'s character.`}</p>${B('reveal', "I'm " + nm(p) + ', show me', 'go')}<div class="r4">${B('quit', 'Leave', 'plain')}</div>`);
  }
  if (s === 'see') {
    const o = (O.peek + 1) % O.n;
    return hud() + (O.pick ? choose(o) : oneRib() + scene(faceHead(o)) + dock(`<h2>This is ${nm(o)}</h2>${B('seen', 'Got it, hide the card', 'go')}${tools(B('sheet:info', 'Info + picture', 'plain'))}`) + (O.sheet === 'info' ? infoSheet(who(o)?.n || '', who(o)) : ''));
  }
  if (s === 'turn') {
    const p = O.turn;
    return hud() + oneRib() + scene(backHead(p, true)) + dock(`<h2>${nm(p)}, you're up!</h2><p>Turn the screen around so everyone but you can see it, then ask away.</p>${B('ready', "I'm not looking, show them", 'go')}${tools(B('ask:-1', 'Give up, show everyone', 'plain'), B('quit', 'Leave', 'plain'))}`);
  }
  if (s === 'play') {
    if (O.n > 2) {
      const p = O.turn;
      return hud() + oneRib() + scene(faceHead(p)) + dock(`${B('ask:' + p, nm(p) + ' guessed it!', 'go')}${B('pass', 'Next player', 't')}${tools(B('sheet:info', 'Info + picture', 'plain'), B('hide', 'Hide the card', 'plain'))}`) + (O.sheet === 'info' ? infoSheet(who(p)?.n || '', who(p)) : '');
    }
    return hud() + oneRib() + scene(head(0, big('Who am I?'))) + dock(`<h2>Take turns asking questions out loud</h2><div class="r2">${seats().map(p => B('ask:' + p, nm(p) + ' guessed it!', p ? 't' : 'n')).join('')}</div>${tools(...seats().map(p => B('repeek:' + p, nm(p) + ' peeks', 'plain')), B('ask:-1', 'Give up', 'plain'), B('quit', 'Leave', 'plain'))}`);
  }
  if (s === 'check') {
    const v = O.check;
    return hud() + oneRib() + scene(backHead(v < 0 ? 0 : v)) + dock(`<h2>${v < 0 ? 'Give up and show everyone?' : `Did ${nm(v)} get it?`}</h2><div class="r2">${B('win:' + v, v < 0 ? 'Show everyone' : O.n > 2 && O.order.length < O.n - 2 ? 'Yes, they got it' : 'Yes, reveal!', 'y')}${B('back', 'Not yet', 'n')}</div>`);
  }
  if (s === 'done') return hud() + `<div class="rib" style="background:var(--ink)">${O.order.length ? nm(O.order[0]) + (O.n > 2 ? ' got it first!' : ' guessed it!') : 'Nobody got it'}</div>` + cards(() => true) + dock(`${B('next', 'Next round', 'go')}<div class="r4">${B('unwin', 'Undo', 'plain')}${B('quit', 'Leave', 'plain')}</div>`);
  if (s === 'again') {
    const o = O.turn;
    return hud() + scene(backHead(o, true)) + dock(`<h2>${nm(o)}, no peeking!</h2>${B('peeked', "I'm " + nm(1 - o) + ', show me', 'go')}<div class="r4">${B('back', 'Never mind', 'plain')}</div>`);
  }
  if (s === 'peeked') {
    const o = O.turn;
    return hud() + scene(faceHead(o)) + dock(`<h2>This is ${nm(o)}</h2>${B('back', 'Hide the card', 'go')}${tools(B('sheet:info', 'Info + picture', 'plain'))}`) + (O.sheet === 'info' ? infoSheet(who(o)?.n || '', who(o)) : '');
  }
  return '';
};

export const oneEnter = () => {
  const s = O.screen, t = $('.tag');
  move($('.dock'), [{ transform: 'translateY(110%)' }, { transform: 'translateY(-4%)', offset: 0.7 }, { transform: 'none' }], 460);
  move($('.rib'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1.08)', offset: 0.7 }, { transform: 'none' }], 460, { delay: 200, fill: 'backwards' });
  if (s !== 'done') move($('.head'), [{ transform: 'translateY(90%)' }, { transform: 'translateY(-4%) scale(.97,1.05)', offset: 0.6 }, { transform: 'none' }], 540);
  document.querySelectorAll('.mini').forEach((m, i) => move(m, [{ transform: 'translateY(60vh) rotate(25deg)' }, { transform: 'translateY(-6%) rotate(-3deg)', offset: 0.75 }, { transform: 'none' }], 500, { delay: i * 80, fill: 'backwards' }));
  if (s === 'see' || s === 'peeked' || (s === 'play' && O.n > 2)) flip(t, 100);
  else if (t && s !== 'done') slap(t, 340);
  if (s === 'done') {
    if (O.order.length) { snd.win(1); party(null, HAT[O.order[0]]); }
    else snd.sad();
  }
};

export const oneInit = hooks => {
  onExit = hooks.exit;
  onCurtain = hooks.curtain;
  onDraw = hooks.draw;
  load();
};

export const oneGo = (k, v) => {
  let cut = ['start', 'quit', 'next', 'seen', 'back', 'lock', 'hgo'].includes(k);
  const was = O.screen;
  if (k === 'honk') { snd.honk(); boing(); return true; }
  if (k === 'exit') { save(); onExit(); return true; }
  if (k === 'sheet') { O.sheet = v; if (!v) clearBulkNote(); onDraw(); move($('.sheet'), [{ transform: 'translateY(100%)' }, { transform: 'none' }], 280); return true; }
  if (k === 'nopic') { const t = oneTarget(); if (t) keepPic(picKey(t), null); onDraw(); return true; }
  snd.tap();
  if (k === 'setup') { O.hosted = false; O.screen = 'setup'; }
  if (k === 'trio') { O.screen = 'trio'; O.n = Math.min(7, O.n); }
  if (k === 'less' || k === 'more') O.n = Math.min(O.screen === 'trio' ? 7 : 8, Math.max(2, O.n + (k === 'more' ? 1 : -1)));
  if (k === 'pick') O.pick = v === '1';
  if (k === 'w') { const i = +v; if (O.worlds.includes(i)) { if (O.worlds.length > 1) O.worlds = O.worlds.filter(x => x !== i); } else O.worlds = [...O.worlds, i].sort((a, b) => a - b); }
  if (k === 'thread' || k === 'deep') O[k] = !O[k];
  if (k === 'start' || k === 'hgo') {
    O.hosted = k === 'hgo';
    if (O.hosted) O.pick = false;
    O.score = Array(8).fill(0);
    O.round = 1;
    resetRound();
    snd.shuffle();
  }
  if (k === 'quit') { O.screen = 'home'; O.sheet = ''; }
  if (k === 'hostin') O.screen = 'hcat';
  if (k === 'catidea') { const p = themeIdeas().filter(t => t !== O.cat); O.cat = p[rnd(p.length)]; save(); onDraw(); flip($('.tag')); return true; }
  if (k === 'catnext') { O.peek = 0; O.draft = O.picks[0]; O.screen = 'hpick'; }
  if (k === 'hback') { O.sheet = ''; O.picks[O.peek] = O.draft.trim(); if (O.peek) { O.peek--; O.draft = O.picks[O.peek]; } else O.screen = 'hcat'; }
  if (k === 'hlock') {
    const t = O.draft.trim();
    if (!t) { $('#pickin')?.focus(); shake(); return true; }
    O.picks[O.peek] = t; O.sheet = '';
    if (O.peek < O.n - 1) { O.peek++; O.draft = O.picks[O.peek]; save(); onDraw(); slap($('.tag')); return true; }
    O.peek = 0; O.draft = ''; O.screen = firstScreen(); cut = true;
  }
  if (k === 'reveal') { O.screen = 'see'; O.draft = ''; }
  if (k === 'seen' || k === 'lock') {
    O.sheet = '';
    if (k === 'lock') {
      const t = O.draft.trim();
      if (!t) { $('#pickin')?.focus(); shake(); return true; }
      O.picks[(O.peek + 1) % O.n] = t; O.draft = '';
    }
    if (O.peek < O.n - 1) { O.peek++; O.screen = 'cover'; }
    else O.screen = firstScreen();
  }
  if (k === 'rand') {
    const p = themePool(O.hosted ? O.cat : (O.thread ? O.th : '')).filter(c => c.n !== O.draft && !(O.hosted && O.picks.includes(c.n)));
    const fallback = C.filter(c => c.w !== OURS);
    O.draft = (p.length ? p : fallback)[rnd(p.length || fallback.length)].n;
    save(); onDraw(); flip($('.tag')); return true;
  }
  if (k === 'ready') { O.screen = 'play'; O.sheet = ''; }
  if (k === 'hide') O.screen = 'turn';
  if (k === 'repeek') { O.turn = 1 - +v; O.screen = 'again'; }
  if (k === 'peeked') O.screen = 'peeked';
  if (k === 'pass') { O.turn = nextOpen(O.turn); O.screen = 'turn'; cut = true; }
  if (k === 'ask') { O.check = +v; O.screen = 'check'; O.sheet = ''; }
  if (k === 'back') O.screen = 'play';
  if (k === 'win') {
    const p = +v; O.sheet = '';
    if (p < 0) O.ended = true;
    else { O.order.push(p); O.score[p] += O.n - O.order.length; }
    if (O.ended || O.order.length >= O.n - 1) { O.screen = 'done'; cut = true; }
    else {
      O.turn = solved(O.turn) ? nextOpen(O.turn) : O.turn;
      O.screen = 'play';
      const g = O.n - O.order.length;
      snd.win(O.order.length, open().length === 0);
      party(null, HAT[p]);
      save(); onDraw(); stamp(`${raw(p)} +${g}`, 'turn'); return true;
    }
  }
  if (k === 'unwin') {
    if (O.ended) O.ended = false;
    else if (O.order.length) {
      const g = O.n - O.order.length, p = O.order.pop();
      O.score[p] -= g; O.turn = p;
    }
    O.screen = 'play';
  }
  if (k === 'next') { O.round++; resetRound(); snd.shuffle(); }
  save();
  if (cut) onCurtain();
  else { onDraw(); if (was !== O.screen) oneEnter(); }
  return true;
};

export const oneInput = e => {
  const i = e.target.id, v = e.target.value;
  if (/^n\d$/.test(i)) O.names[+i[1]] = v;
  else if (i === 'hn') O.host = v;
  else if (i === 'cat') { O.cat = v; const el = $('#catc'); if (el) el.textContent = v || 'What do they share?'; }
  else if (i === 'pickin') {
    O.draft = v;
    const t = $('.tag');
    if (t) {
      const u = v.trim() ? pic(v) : '';
      const e = v.trim() && !u ? emo(v) : '';
      t.className = 'tag ' + (v.trim() ? (v.length > 13 ? 'long ' : '') + (u || e ? 'pic' : '') : 'back');
      t.innerHTML = `${u ? `<img src="${esc(u)}" alt="${esc(v)}">` : e ? `<span class="emo" aria-hidden="true">${e}</span>` : ''}${big(v || '?')}`;
    }
  }
  save();
};

export const oneKey = e => {
  const id = e.target.id;
  if (e.key === 'Escape' && O.sheet) return oneGo('sheet', '');
  if (e.target.tagName === 'INPUT' && e.key === 'Enter') {
    if (id === 'pickin') oneGo(O.screen === 'hpick' ? 'hlock' : 'lock');
    if (id === 'cat') oneGo('catnext');
  }
};

export const oneSheet = () => O.sheet;
export const oneCloseSheet = () => { O.sheet = ''; onDraw(); };
