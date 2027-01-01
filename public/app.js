// Unified Guess your character client: Cloudflare Workers + Durable Objects WebSocket rooms + one-screen mode.
import { C, T, W, norm, from, setOurs, OURS } from './deck.js';
import { lim, openSeats, themeKeys, themeText } from './engine.js';
import {
  $, esc, mem, calm, isMuted, setMuted, unlockAudio,
  snd, move, shake, flashBad, stamp, boing, slap, flick, launch, flip, party, toast,
  HAT, head, big, emo, cardHead, ART, pic, pics, picKey, artCredit, keepPic, loadPics, shrink,
  missingPics, bulkImport, clearBulkNote, findPicUrl,
  B, P, scene, dock, rib, sheet, tools, word2, rulesHtml, bulkSheet
} from './shared.js';
import { oneInit, oneView, oneEnter, oneGo, oneInput, oneKey, oneTarget, oneSheet, oneCloseSheet } from './one.js';

const app = $('#app');

// ---- URL invite & room handling (strip secret ?invite= from address bar once saved!)
const params = new URLSearchParams(location.search);
const urlInvite = params.get('invite');
const urlRoom = (params.get('room') || '').toUpperCase().replace(/[^A-Z2-9]/g, '');
if (urlInvite && urlInvite.length >= 8) mem.set('gyc-invite', urlInvite);
if (urlInvite || urlRoom) {
  const clean = new URL(location.href);
  clean.searchParams.delete('invite');
  if (urlRoom.length === 5) clean.searchParams.set('room', urlRoom);
  else clean.searchParams.delete('room');
  history.replaceState(null, '', clean.pathname + clean.search + clean.hash);
}

const S = {
  invite: mem.get('gyc-invite') || (urlInvite && urlInvite.length >= 8 ? urlInvite : ''),
  token: mem.get('gyc-device') || '',
  name: mem.get('gyc-name') || '',
  join: urlRoom.length === 5 ? urlRoom : '',
  inviteDraft: '',
  code: '',
  err: '',
  sheet: '',
  draft: '',
  cat: '',
  hpicks: {},
  hi: 0,
  hstep: 'cat',
  who: null,
  add: '',
  naming: false,
  hideMe: mem.get('gyc-hideme') === '1',
  filter: '',
  ours: null,
  mode: 'online', // 'online' | 'one'
  wsOk: true
};

// auth: 'out' (no invite / standalone), 'wait', 'needname', 'ready'
let auth = S.invite ? 'wait' : 'out';
let person = null, people = [], rooms = [], ours = [];
let R = null, roomPics = {}, ws = null, reconnectTimer = 0, pingTimer = 0, retryMs = 800, lastEv = 0, wantRoom = '', pickingFive = false;
let busy = false, pend = null;
const offered = new Set();

const api = async (path, opts = {}) => {
  const headers = { 'x-invite-token': S.invite, ...(opts.headers || {}) };
  if (S.token) headers['x-device-token'] = S.token;
  if (opts.body && !headers['content-type']) headers['content-type'] = 'application/json';
  const res = await fetch(path, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

const savedOpts = () => {
  try {
    const o = JSON.parse(mem.get('gyc-opts') || '{}'), r = {};
    if (Array.isArray(o.worlds) && o.worlds.length) r.worlds = o.worlds.filter(i => W[i]);
    if (Array.isArray(o.no)) r.no = o.no;
    for (const k of ['deep', 'thread', 'vote']) if (typeof o[k] === 'boolean') r[k] = o[k];
    if (['deck', 'pick', 'host'].includes(o.mode)) r.mode = o.mode;
    return r;
  } catch { return {}; }
};
const saveOpts = o => mem.set('gyc-opts', JSON.stringify({ ...savedOpts(), ...o }));

const applyGroup = d => {
  if (Array.isArray(d.people)) people = d.people;
  if (Array.isArray(d.rooms)) rooms = d.rooms;
  if (Array.isArray(d.ours)) { ours = d.ours; setOurs(ours); }
  if (d.me) {
    person = d.me;
    if (!S.naming) S.name = d.me.name;
  }
};

const connectGroup = async () => {
  if (!S.invite) { auth = 'out'; return redraw(); }
  auth = 'wait';
  redraw();
  const { ok, status, data } = await api('/api/group/hello', { method: 'POST', body: JSON.stringify({ deviceToken: S.token }) });
  if (!ok) {
    if (status === 403) {
      S.invite = '';
      mem.set('gyc-invite', '');
      S.err = data.error || 'That invite link is not valid.';
    } else {
      S.err = data.error || 'Could not reach the game server.';
    }
    auth = 'out';
    return redraw();
  }
  S.err = '';
  applyGroup(data);
  if (!person) { auth = 'needname'; return redraw(); }
  auth = 'ready';
  redraw();
  const auto = urlRoom.length === 5 ? urlRoom : (S.join || mem.get('gyc-room') || '');
  if (S.mode !== 'one' && /^[A-Z2-9]{5}$/.test(auto)) enterRoom(auto);
};

const refreshGroup = async () => {
  if (!S.invite) return;
  const { ok, data } = await api('/api/group/hello', { method: 'POST', body: JSON.stringify({ deviceToken: S.token }) });
  if (ok) {
    applyGroup(data);
    if (!R || S.sheet === 'board' || (S.sheet === 'settings' && S.ours === null)) redraw();
  }
};

// ---- WebSocket live room
const stopWs = () => {
  clearTimeout(reconnectTimer);
  clearInterval(pingTimer);
  reconnectTimer = 0;
  pingTimer = 0;
  const old = ws;
  ws = null;
  if (old) { old.onclose = null; try { old.close(); } catch {} }
};

const leaveLocal = (why = '') => {
  stopWs();
  wantRoom = '';
  const had = R;
  R = null;
  roomPics = {};
  offered.clear();
  S.code = '';
  S.sheet = '';
  S.err = why;
  S.hpicks = {};
  S.wsOk = true;
  document.body.classList.remove('claiming');
  mem.set('gyc-room', '');
  refreshGroup();
  had ? curtain() : redraw();
};

const enterRoom = async code => {
  stopWs();
  wantRoom = code;
  S.code = code;
  S.err = '';
  roomPics = {};
  offered.clear();
  lastEv = 0;
  retryMs = 800;
  // Probe first so missing/expired codes show a real message instead of retrying WS forever.
  const { ok, status, data } = await api(`/api/rooms/${code}`);
  if (wantRoom !== code) return;
  if (!ok) {
    if ([400, 401, 403, 404].includes(status)) return leaveLocal(data.error || "That room isn't open. Check the code.");
  }
  openWs(code);
};

const openWs = code => {
  if (!wantRoom || wantRoom !== code || !S.invite || !S.token) return;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const qs = new URLSearchParams({ invite: S.invite, token: S.token });
  const sock = new WebSocket(`${proto}//${location.host}/ws/room/${code}?${qs}`);
  ws = sock;
  sock.onopen = () => {
    if (sock !== ws) return;
    S.wsOk = true;
    retryMs = 800;
    clearInterval(pingTimer);
    pingTimer = setInterval(() => { if (sock.readyState === 1) sock.send('ping'); }, 25000);
  };
  sock.onmessage = e => {
    if (sock !== ws || e.data === 'pong') return;
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (msg.type === 'state') {
      if (msg.pics && typeof msg.pics === 'object') roomPics = msg.pics;
      hear(msg.room);
    } else if (msg.type === 'pic' && msg.key && msg.data) {
      roomPics[msg.key] = msg.data;
      patchPic(msg.key, msg.data);
    } else if (msg.type === 'toast') {
      toast(msg.msg);
    } else if (msg.type === 'closed' || msg.type === 'error') {
      leaveLocal(msg.msg || 'That room has closed.');
    }
  };
  sock.onclose = ev => {
    if (sock !== ws) return;
    clearInterval(pingTimer);
    ws = null;
    if (!wantRoom) return;
    if (ev.code === 1008) return leaveLocal('That room is full. Eight is the most.');
    S.wsOk = false;
    if (R) toast('Reconnecting...');
    reconnectTimer = setTimeout(() => { retryMs = Math.min(8000, retryMs * 1.6); openWs(code); }, retryMs);
  };
};

addEventListener('online', () => { if (wantRoom && !ws) openWs(wantRoom); });

const send = msg => {
  if (!ws || ws.readyState !== 1) return toast('Reconnecting to room...');
  ws.send(JSON.stringify(msg));
};

// ---- Helpers on R
const me = () => R.you;
const pl = id => R.players.find(p => p.id === id);
const raw = id => pl(id)?.name || 'Someone';
const nm = id => esc(raw(id));
const hue = id => pl(id)?.hue ?? 0;
const playing = () => R.seats.includes(me());
const solved = id => R.order.includes(id);
const out = id => R.out.includes(id);
const openNow = () => R.seats.filter(id => !R.order.includes(id) && !R.out.includes(id));
const mineOpen = () => playing() && !solved(me()) && !out(me());
const lead = () => R.leader === me();
const place = id => { const i = R.order.indexOf(id) + 1; return ['1st', '2nd', '3rd'][i - 1] || i + 'th'; };
const pk = id => id + '|' + (R.cards[id]?.n || '');
const picOf = id => { const c = R.cards[id]; return c ? roomPics[pk(id)] || pic(c.n) : ''; };

// Targeted DOM update when only a room picture arrives (no full redraw flicker!).
const patchPic = (keyStr, data) => {
  const sep = keyStr.indexOf('|');
  const id = sep < 0 ? keyStr : keyStr.slice(0, sep);
  const cardName = sep < 0 ? '' : keyStr.slice(sep + 1);
  if (cardName && R?.cards?.[id]?.n !== cardName) return;
  const headEl = document.querySelector(`.head[data-id="${CSS.escape(id)}"]`);
  if (!headEl) return;
  const tag = headEl.querySelector('.tag');
  if (!tag) return;
  const existing = tag.querySelector('img');
  if (existing) { existing.src = data; return; }
  const emoEl = tag.querySelector('.emo');
  const img = document.createElement('img');
  img.src = data;
  img.alt = R?.cards?.[id]?.n || '';
  if (emoEl) emoEl.replaceWith(img);
  else tag.prepend(img);
  tag.classList.add('pic');
};

const smallPic = async d => {
  const i = new Image();
  i.src = d;
  await i.decode();
  for (const [z, q] of [[300, 0.72], [240, 0.6], [170, 0.5]]) {
    const k = Math.min(1, z / Math.max(i.naturalWidth, i.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, i.naturalWidth * k);
    c.height = Math.max(1, i.naturalHeight * k);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const o = c.toDataURL('image/jpeg', q);
    if (o.length < 26000) return o;
  }
  return '';
};

const sharePic = async (targetId, d) => {
  if (!R || !d || !R.cards[targetId]) return false;
  let o = '';
  try { o = await smallPic(d); } catch { return false; }
  if (!o || !R) return false;
  const res = await api(`/api/rooms/${S.code}/pic`, {
    method: 'POST',
    body: JSON.stringify({ round: R.round, targetId, cardName: R.cards[targetId].n, data: o })
  }).catch(() => ({ ok: false }));
  return !!res.ok;
};

const offerPics = async () => {
  if (!R || !['play', 'done'].includes(R.phase)) return;
  for (const id of R.seats) {
    const c = R.cards[id];
    const k = pk(id);
    if (!c || roomPics[k] || offered.has(k)) continue;
    const d = pics[picKey(c.n)];
    if (d) {
      const ok = await sharePic(id, d);
      if (ok) offered.add(k);
    }
  }
};

// ---- Spotlight + all-jesters-stare pupils during claim!
const updateSpotlight = () => {
  const claimId = R?.claim?.id;
  document.body.classList.toggle('claiming', !!claimId);
  if (!claimId) {
    document.querySelectorAll('.head.stare').forEach(el => el.classList.remove('stare'));
    return;
  }
  requestAnimationFrame(() => {
    const targetEl = document.querySelector(`.stage .head[data-id="${CSS.escape(claimId)}"]`);
    if (!targetEl) return;
    const tr = targetEl.getBoundingClientRect();
    const tx = tr.left + tr.width / 2, ty = tr.top + tr.height * 0.45;
    document.body.style.setProperty('--sx', `${(tx / innerWidth) * 100}%`);
    document.body.style.setProperty('--sy', `${(ty / innerHeight) * 100}%`);
    document.querySelectorAll('.stage .head').forEach(el => {
      if (el === targetEl) { el.classList.remove('stare'); return; }
      const r = el.getBoundingClientRect();
      const dx = tx - (r.left + r.width / 2), dy = ty - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy) || 1;
      el.style.setProperty('--lx', `${(dx / len) * 10}px`);
      el.style.setProperty('--ly', `${(dy / len) * 6}px`);
      el.classList.add('stare');
    });
  });
};

// ---- React to live room events
const hear = d => {
  const old = R;
  if (old && d.code === old.code && (d.rev || 0) < (old.rev || 0)) return;
  R = d;
  mem.set('gyc-room', S.code);
  const ev = old && d.ev?.n !== lastEv ? d.ev : null;
  lastEv = d.ev?.n || 0;
  if (!old) S.sheet = '';
  if (old && (old.round !== R.round || old.phase !== R.phase)) {
    if (!['settings', 'bulk', 'board'].includes(S.sheet)) S.sheet = '';
  }
  if (!old || old.round !== R.round || !['play', 'done'].includes(R.phase)) offered.clear();
  if (!!R.claim !== !!old?.claim || (S.sheet === 'card' && !pl(S.who))) S.sheet = '';
  if (R.phase === 'pick' && old?.phase !== 'pick') {
    S.hpicks = {}; S.hi = 0; S.hstep = 'cat'; S.cat = ''; S.draft = ''; pickingFive = false;
  }
  react(old, ev);
  if (['play', 'done'].includes(R.phase) && (!old || old.phase !== R.phase || old.round !== R.round)) {
    setTimeout(offerPics, 500);
  }
};

const react = (old, ev) => {
  const k = ev?.k;
  const jesterEl = id => document.querySelector(`.head[data-id="${CSS.escape(id)}"]`);
  if (k === 'right') {
    const pos = R.order.indexOf(ev.id) + 1;
    const isLast = openNow().length === 0 && pos > 1;
    snd.win(pos, isLast);
    stamp(raw(ev.id) + ' got it!' + (ev.pts ? ' +' + ev.pts : ''), 'turn');
    draw();
    const el = jesterEl(ev.id);
    party(el, HAT[hue(ev.id)]);
    move(el, [{ transform: 'none' }, { transform: 'translateY(-45%) rotate(-360deg) scale(1.15)', offset: 0.45 }, { transform: 'translateY(0) scale(1.15,.8)', offset: 0.75 }, { transform: 'none' }], 1050);
    if (R.phase === 'done') {
      document.querySelectorAll('.head .tag').forEach((t, i) => flip(t, 800 + i * 110));
      refreshGroup();
    }
    return;
  }
  if (k === 'wrong') {
    snd.sad();
    flashBad();
    stamp('Nope!', '', '#ff8090');
    draw();
    const el = jesterEl(ev.id);
    if (el) {
      el.classList.add('dizzy');
      move(el, [0, -8, 8, -7, 7, 0].map(x => ({ transform: `translateX(${x}%) rotate(${x}deg)` })), 680);
      setTimeout(() => { if (el.isConnected) el.classList.remove('dizzy'); }, 1500);
    }
    return;
  }
  if (!old || k === 'round' || k === 'lobby' || k === 'vote' || (k === 'fives' && !ev.id) || (old.phase !== R.phase && k !== 'undo' && k !== 'end')) {
    if (k === 'round' || k === 'vote') snd.shuffle();
    return curtain();
  }
  redraw();
  if (k === 'claim') {
    snd.roll();
    move($('.dock'), [{ transform: 'translateY(100%)' }, { transform: 'none' }], 340);
  }
  if (k === 'join') {
    snd.join();
    move(jesterEl(ev.id), [{ transform: 'translateY(120%)' }, { transform: 'translateY(-12%)', offset: 0.6 }, { transform: 'none' }], 560);
  }
  if (k === 'swap') {
    const el = jesterEl(ev.id);
    const oldTag = el?.querySelector('.tag');
    if (oldTag) flick(oldTag);
    setTimeout(() => slap(jesterEl(ev.id)?.querySelector('.tag')), calm ? 0 : 200);
    toast(ev.id === me() ? 'You got a new card.' : raw(ev.id) + ' got a new card.');
    setTimeout(offerPics, 900);
  }
  if (k === 'fives' && ev.id === me()) {
    snd.shuffle();
    document.querySelectorAll('.cat').forEach((t, i) => flip(t, i * 75));
  }
  if (k === 'picked') { snd.slap(); if (ev.id !== me()) toast(raw(ev.id) + ' has picked.'); }
  if (k === 'more') { snd.shuffle(); document.querySelectorAll('.cat').forEach((t, i) => flip(t, i * 110)); }
  if (k === 'end') { document.querySelectorAll('.head .tag').forEach((t, i) => flip(t, i * 110)); refreshGroup(); }
  if (k === 'out') toast(raw(ev.id) + (ev.id === me() ? ", here's who you were." : ' gave up and can see their card now.'));
  if (k === 'undo') toast('Last move undone.');
};

// ---- Stage pieces
const jester = id => {
  const c = R.cards[id], seat = R.seats.includes(id), round = R.phase === 'play' || R.phase === 'done', n = raw(id);
  const note = solved(id) ? ` ${place(id)}${R.rp[id] ? ' +' + R.rp[id] : ''}` : (R.first === id && R.phase === 'play' ? ' first' : '');
  const plate = `<div class="plate" style="background:${HAT[hue(id)]}"><span class="nm">${nm(id)}${id === me() ? ' (you)' : ''}</span>${note}${R.round ? `<b class="pts" title="Points tonight">${pl(id)?.score || 0}</b>` : ''}</div>`;
  const isClaimer = R.claim?.id === id;
  const opts = {
    id, action: 'tap:' + id, ariaLabel: n, plate,
    extraCls: `${solved(id) ? 'won' : ''}${isClaimer ? ' claimer' : ''}`,
    face: solved(id) ? 'happy' : 'normal',
    crown: solved(id)
  };
  if (!round || !seat) {
    return head(hue(id), big(round ? (R.opts.mode === 'host' && id === R.leader ? 'Host' : 'In next round') : (R.phase === 'pick' && seat ? '?' : n)), { ...opts, cls: !round && n.length > 9 && R.phase === 'lobby' ? 'long' : '' });
  }
  return c
    ? cardHead(hue(id), c.n, c.w === 0 ? 'League of Legends' : c.s, picOf(id), opts)
    : head(hue(id), big('Who am I?'), opts);
};
const stage = () => `<div class="stage">${R.players.filter(p => !(S.hideMe && p.id === me() && R.phase === 'play' && R.players.length > 1)).map(p => jester(p.id)).join('')}</div>`;
const all = () => (R && R.seats.length > 2 ? 'You all ' : 'You both ');

const inviteUrl = (code = '') => {
  const u = new URL(location.origin + location.pathname);
  if (code) u.searchParams.set('room', code);
  if (S.invite) u.searchParams.set('invite', S.invite);
  return u.toString();
};
const copyText = async (text, okMsg = 'Copied!') => {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch { toast('Copy blocked by browser.'); }
};

const picking = () => R?.phase === 'pick' && R.opts.mode === 'host' && lead() && S.hstep === 'who';
const target = () => {
  if (S.mode === 'one') { const n = oneTarget(); return n ? { n } : null; }
  if (picking()) return { n: S.draft.trim() };
  if (R && S.sheet === 'card' && ['play', 'done'].includes(R.phase) && R.cards[S.who]) return { n: R.cards[S.who].n, id: S.who };
  return null;
};
const addPic = async f => {
  const t = target();
  if (!t?.n) { const m = $('#picmsg'); if (m) m.textContent = 'Type a name first, then add the picture.'; return; }
  try {
    const d = await shrink(f);
    await keepPic(picKey(t.n), d);
    if (t.id) sharePic(t.id, d);
    if (S.mode === 'one') oneCloseSheet();
    else { S.sheet = ''; draw(); }
    slap(document.querySelector(t.id ? `.head[data-id="${CSS.escape(t.id)}"] .tag` : '.tag'));
  } catch {
    const m = $('#picmsg');
    if (m) m.textContent = 'That file could not be read as a picture. Try another one.';
  }
};

// ---- Sheets
const sources = () => {
  const m = new Map();
  for (const c of C) if (c.w < 12 && c.w > 0) m.set(c.s, (m.get(c.s) || 0) + 1);
  return [...m].filter(([, n]) => n > 1).map(([k]) => k).sort((a, b) => a.localeCompare(b));
};
const cardSheet = () => {
  const p = pl(S.who); if (!p) return '';
  const open = R.phase === 'play' && openNow().includes(p.id), can = open && !R.claim;
  if (!R.cards[p.id]) {
    return sheet(`<h2>This is you</h2><p>No peeking. If your friends say your card is a bad one, get a different one.</p><div class="row">${lead() && open ? B('swap:' + p.id, 'Swap my card', 't') : ''}${open ? B('giveup', 'Give up and show it') : ''}${B('hideme', 'Hide my jester')}${B('who:' + p.id, 'My name and score')}</div>`);
  }
  const c = R.cards[p.id], n = c.n;
  return sheet(`<p>${nm(p.id)} is</p><h2>${esc(n)}</h2>${lead() && open && !R.claim ? B('got:' + p.id, nm(p.id) + ' guessed it!', 'go') : ''}${can ? `<h3>Not a good one for ${nm(p.id)}?</h3><div class="r2">${B('swap:' + p.id, 'Swap this card', 't')}${B('never:' + p.id, "They don't know it", 's')}</div>${p.m ? '' : `<p style="font-size:14px">"They don't know it" also stops ${nm(p.id)} getting it again.</p>`}` : ''}${c.s ? `<ul class="facts"><li>${esc('From ' + W[c.w][0] + ': ' + c.s)}</li>${[...c.g].map(k => `<li>${T[k][1]}</li>`).join('')}</ul>` : ''}<h3>${picOf(p.id) ? 'Change the picture' : 'Add a picture'}</h3><p>Find one, copy the image, then press Ctrl+V or Cmd+V here. Everyone who can see this card gets it.</p><div class="row"><a class="btn t" href="${findPicUrl(n)}" target="_blank" rel="noopener">Find a picture</a>${B('file', 'Choose a file')}</div><p id="picmsg" role="status"></p>${!pics[picKey(n)] && !roomPics[pk(p.id)] && artCredit(n) ? `<p style="font-size:14px">Picture: <a href="${esc(artCredit(n)[1])}" target="_blank" rel="noopener">${esc(artCredit(n)[0])}</a></p>` : ''}<div class="row">${lead() && open ? B('giveup:' + p.id, 'They give up') : ''}${B('who:' + p.id, 'Name and score')}</div>`);
};
const infoSheet = () => {
  const n = target()?.n || '';
  return sheet(`<h3>${n && pic(n) ? 'Change the picture' : 'Add a picture'}</h3><p>Find one, copy the image, then press Ctrl+V or Cmd+V here.</p><div class="row">${n ? `<a class="btn t" href="${findPicUrl(n)}" target="_blank" rel="noopener">Find a picture</a>` : ''}${B('file', 'Choose a file')}</div><p id="picmsg" role="status"></p>`);
};
const settingsSheet = () => {
  const o = R.opts;
  return sheet(`<h2>Game settings</h2><div class="names">${P('mode:pick', 'Pick for each other', o.mode === 'pick')}${P('mode:deck', 'Deal from the deck', o.mode === 'deck')}${P('mode:host', "I'll host and pick", o.mode === 'host')}</div><p>${{ deck: 'The game deals everyone a character.', pick: 'Everyone gets five cards and picks one for a friend.', host: 'You choose the shared category, the characters and the pictures. The others guess.' }[o.mode]}</p>${o.mode !== 'host' ? `<h3>Category each round</h3><div class="chips">${P('cats:vote', 'We choose from three', o.thread && o.vote !== false)}${P('cats:random', 'Surprise us', o.thread && o.vote === false)}${P('cats:none', 'No category', !o.thread)}</div><h3>Who and what is in the deck</h3><div class="chips">${W.map((w, i) => (i === OURS && !ours.length ? '' : P('w:' + i, w[0], o.worlds.includes(i)))).join('')}${P('opt:deep', 'Obscure ones', o.deep)}</div><div class="row">${B('sheet:know', "What we do and don't know", 't')}${B('sheet:ours', 'Add our own cards', 't')}</div>` : ''}`);
};
const knowSheet = () => {
  const no = new Set(R.opts.no || []), f = S.filter.trim().toLowerCase();
  return sheet(`<h2>What does everyone know?</h2><p>Tap anything your group doesn't know and it won't be dealt.</p><input id="filter" autocomplete="off" aria-label="Find a show or game" placeholder="Find a show or game" value="${esc(S.filter)}"><div class="chips">${sources().filter(x => !f || x.toLowerCase().includes(f)).map(x => `<button data-a="src:${esc(x)}" aria-pressed="${!no.has(x)}" class="${no.has(x) ? '' : 'on'}">${esc(x)}</button>`).join('')}</div><div class="row">${B('sheet:settings', 'Back to settings')}</div>`);
};
const oursSheet = () => sheet(`<h2>Our own cards</h2><p>Inside jokes, friends, your own champions, anything. One per line. Add where it's from after a dash if you like.</p><textarea id="ours" rows="9" placeholder="Wizard - Siege of Champions&#10;Trey's dog">${esc(S.ours ?? ours.map(c => c.n + (c.s && c.s !== 'Our own cards' ? ' - ' + c.s : '')).join('\n'))}</textarea><p style="font-size:14px">Stored privately in your group database — never pushed to GitHub.</p>${B('saveours', 'Save our cards', 'go')}<div class="row">${B('sheet:settings', 'Back to settings')}</div>`);
const notesKey = () => 'gyc-notes-' + S.code + '-' + R.round;
const notesSheet = () => sheet(`<h2>Your notes</h2><p>Only you can see these. They clear each round.</p><textarea id="notes" rows="7" placeholder="Human: yes&#10;From a movie: no&#10;Still not Jesus">${esc(mem.get(notesKey()) || '')}</textarea>`);
const gotList = () => `<div class="names">${openNow().map(id => `<button id="b-mark-${id}" data-a="mark:${id}" style="background:${HAT[hue(id)]};color:#fff">${id === me() ? 'I got mine' : nm(id)}</button>`).join('')}</div>`;
const gotSheet = () => sheet(`<h2>Who got theirs?</h2><p>Tap them in the order they guessed it. First scores the most.</p>${gotList()}`);
const nextSheet = () => {
  const a = openNow();
  return sheet(lead() ? `<h2>Did anyone get theirs?</h2><p>Tap them in the order they guessed it, so they get their points. Anyone you leave out scores nothing.</p>${gotList()}${B('next!', 'Next round', 'go')}` : `<h2>Still guessing: ${a.map(nm).join(', ')}</h2><p>Everyone keeps the points they've earned. Move on without them?</p><div class="r2">${B('sheet:', 'Keep playing', 't')}${B('next!', 'Next round', 'go')}</div>`);
};
const ownSheet = () => sheet(`<h2>Type a character for ${nm(R.picksFor)}</h2><div class="q"><input id="ownin" maxlength="40" autocomplete="off" aria-label="Character" placeholder="Anyone you like" value="${esc(S.draft)}">${B('lock', 'Use it', 'go')}</div>`);
const catsSheet = () => {
  const f = S.filter.trim().toLowerCase();
  return sheet(`<h2>Pick any category</h2><input id="filter" autocomplete="off" aria-label="Find a category" placeholder="Find a category" value="${esc(S.filter)}"><div class="chips">${themeKeys(R).map(k => [k, themeText(k)]).filter(([, t]) => !f || t.toLowerCase().includes(f)).map(([k, t]) => `<button data-a="choose:${k}">${esc(t[0].toUpperCase() + t.slice(1))}</button>`).join('')}</div>`);
};
const lastSheet = () => sheet(`<h2>Last round</h2>${R.last?.length ? `<ol class="board">${R.last.map(x => `<li><b>${esc(x.p)}</b><span>${esc(x.n)}${x.s ? ', ' + esc(x.s) : ''}</span></li>`).join('')}</ol>` : '<p>Nothing yet.</p>'}`);
const boardSheet = () => {
  const a = [...people].sort((x, y) => (y.pts || 0) - (x.pts || 0) || (y.wins || 0) - (x.wins || 0)).filter(p => p.rounds || p.id === person?.id).slice(0, 30);
  return sheet(`<h2>All-time scoreboard</h2>${a.length ? `<ol class="board">${a.map(p => `<li class="${p.id === person?.id ? 'me' : ''}"><b>${esc(p.name)}</b><span>${+p.wins || 0} won of ${+p.rounds || 0}</span><strong>${+p.pts || 0}</strong></li>`).join('')}</ol>` : '<p>Nobody has finished a round yet.</p>'}`);
};
const whoSheet = () => {
  const p = pl(S.who); if (!p) return '';
  const self = p.id === me(), a = people.find(x => x.id === p.id);
  return sheet(`<h2>${esc(p.name)}${self ? ' (you)' : ''}</h2><p>${p.score} ${p.score === 1 ? 'point' : 'points'} tonight${a?.rounds ? `, ${+a.pts || 0} all time` : ''}.${p.id === R.leader ? ' Runs the room.' : ''}${p.m ? ` ${nm(R.leader)} marks their guesses.` : ''}</p>${self || (lead() && p.m) ? `<label>Change name<input id="rename" maxlength="16" value="${esc(p.name)}"></label>${B('rename:' + p.id, 'Save name', 't')}` : ''}${lead() ? `<h3>Fix their score</h3><div class="row">${B('pts:-1', 'Take a point')}${B('pts:1', 'Give a point')}</div>` : ''}<div class="row">${lead() && !self ? (p.m ? '' : B('lead:' + p.id, 'Let them run the room', 't')) + B('drop:' + p.id, 'Remove from room') : ''}${self && !lead() ? B('lead:' + p.id, 'Run the room myself', 't') : ''}</div>`);
};
const inviteSheet = () => sheet(`<h2>Get your friends in</h2><p>Paste this link into Discord — it takes your friends straight into room <b>${esc(S.code)}</b> with your group's scoreboard and custom cards.</p>${B('copylink', 'Copy invite link', 'go')}<p style="font-size:14px">Room code: <b>${esc(S.code)}</b>. Voice chat happens in Discord.</p><h3>No link handy?</h3><p>Add their name in the lobby and mark their guesses from your screen.</p>`);
const joinLinkSheet = () => sheet(`<h2>Join your friend group</h2><p>Paste the invite link from Discord (or just the invite token).</p><div class="q"><input id="invlink" autocomplete="off" aria-label="Invite link" placeholder="https://guesswho.tylermayberry.dev/?invite=..." value="${esc(S.inviteDraft)}">${B('useinvite', 'Join', 'go')}</div>`);
const moreSheet = () => sheet(`<h2>Round ${R.round}, room ${esc(S.code)}</h2><p><span class="net-dot${S.wsOk ? '' : ' off'}"></span>${S.wsOk ? 'Connected live' : 'Reconnecting...'}</p>${rulesHtml}${lead() ? `<h3>Add a friend to the next round</h3><div class="q"><input id="add" maxlength="16" autocomplete="off" aria-label="Friend's name" placeholder="Their name" value="${esc(S.add)}">${B('add', 'Add', 't')}</div>` : ''}<div class="row">${B('copylink', 'Copy invite link', 't')}${R.phase === 'play' && mineOpen() ? B('giveup', 'Give up and show my card') : ''}${playing() && !S.hideMe ? B('hideme', 'Hide my jester') : ''}${R.last?.length ? B('sheet:last', 'Who was everyone last round?') : ''}${lead() && R.phase === 'play' ? B('end', "Show everyone's card") : ''}${lead() ? B('tolobby', 'Back to lobby') : ''}${B('sheet:board', 'Scoreboard')}${B('leave', 'Leave room')}</div>`);
const sheets = () => ({ info: infoSheet, card: cardSheet, settings: settingsSheet, know: knowSheet, ours: oursSheet, notes: notesSheet, next: nextSheet, got: gotSheet, own: ownSheet, cats: catsSheet, last: lastSheet, who: whoSheet, bulk: bulkSheet, how: () => sheet(`<h2>How to play</h2>${rulesHtml}`), board: boardSheet, invite: inviteSheet, joinlink: joinLinkSheet, more: moreSheet }[S.sheet]?.() || '');

// ---- Online screens
const title = () => `<h1 class="ttl" aria-label="Guess your character">${word2('Guess your character')}</h1>`;
const front = () => {
  const err = S.err ? `<p role="alert" class="err">${esc(S.err)}</p>` : '';
  if (auth === 'wait') return title() + scene(head(0, big('Who goes there?'))) + dock(`<h2>Connecting...</h2>${tools(B('one', 'Play on one screen', 'plain'), B('sheet:how', 'How to play', 'plain'))}`);
  if (auth === 'out') return title() + scene(head(0, big('Who am I?'))) + dock(`<h2>Pass one screen with 2–8 friends</h2><p>Everyone sees every character except their own. Deal from 1,640+ cards, pick for each other, or let one player host.</p>${err}<div class="r2">${B('one', 'Play on one screen', 'go')}${B('sheet:joinlink', 'Have an invite link?', 't')}</div>${tools(B('sheet:how', 'How to play', 'plain'), B('sheet:bulk', 'Add pictures', 'plain'))}`);
  if (auth === 'needname' || S.naming) return title() + scene(head(2, big(S.name || 'Your name?'), { cls: S.name.length > 13 ? 'long' : '' })) + dock(`<h2>What should we call you?</h2><div class="q"><input id="name" maxlength="16" autocomplete="nickname" aria-label="Your player name" placeholder="Your player name" value="${esc(S.name)}">${B('setname', "That's me", 'go')}</div><p>No password needed — your name and score stay saved on this device.</p>${err}${tools(person && S.naming ? B('cancelname', 'Cancel', 'plain') : '', B('one', 'Play on one screen', 'plain'), B('sheet:how', 'How to play', 'plain'), B('sheet:bulk', 'Add pictures', 'plain'))}`);
  const openRooms = rooms.map(r => B('open:' + r.code, `Join ${esc(r.leaderName || 'the')}'s room (${r.count})`, 't')).join('');
  return title() + scene(head(0, big('Hi, ' + person.name + '!'), { cls: person.name.length > 8 ? 'long' : '' })) + dock(`${err}${openRooms}${B('new', 'Make a room', 'go')}<div class="q"><input id="join" maxlength="12" autocomplete="off" autocapitalize="characters" aria-label="Room code" placeholder="Or type a room code" value="${esc(S.join)}">${B('join', 'Join', 's')}</div><p>${+person.pts || 0} points all time. <button class="link" data-a="naming">Change name</button></p>${tools(B('one', 'One screen', 'plain'), B('sheet:board', 'Scoreboard', 'plain'), B('sheet:how', 'How to play', 'plain'), B('sheet:bulk', 'Add pictures', 'plain'))}`);
};

const roomView = () => {
  const L = nm(R.leader), leave = B('leave', 'Leave', 'plain');
  if (R.phase === 'lobby') {
    const n = R.players.length - (R.opts.mode === 'host' ? 1 : 0);
    return stage() + dock(lead()
      ? `<h2>${R.players.length < 2 ? 'Get your friends in' : R.players.length + ' in the room'}</h2><p>Room code <b>${esc(S.code)}</b></p><div class="q"><input id="add" maxlength="16" autocomplete="off" aria-label="Friend's name" placeholder="Add a friend without a screen" value="${esc(S.add)}">${B('add', 'Add', 't')}</div><div class="r2">${B('sheet:settings', 'Settings', 's')}${B('start', 'Curtain up', 'go', n < 2 ? 'disabled' : '')}</div>${tools(B('copylink', 'Copy invite link', 'plain'), B('sheet:invite', 'Invite help', 'plain'), B('sheet:how', 'How to play', 'plain'), B('sheet:bulk', 'Add pictures', 'plain'), leave)}`
      : `<h2>You're in, ${nm(me())}. ${L} starts the game.</h2>${rulesHtml}${tools(B('copylink', 'Copy invite link', 'plain'), B('sheet:bulk', 'Add pictures', 'plain'), leave)}`);
  }
  if (R.phase === 'vote') {
    const o = R.vote.o, v = R.vote.v, whoVoted = o.map(k => Object.keys(v).filter(id => v[id] === k && pl(id)));
    return `<div class="cats">${o.map((k, i) => `<button class="cat" style="background:${HAT[i]}" data-a="${lead() ? 'choose' : 'vote'}:${k}" aria-pressed="${v[me()] === k}"><small>${all()}</small>${esc(themeText(k))}${whoVoted[i].length ? `<em>${whoVoted[i].map(nm).join(', ')}</em>` : ''}</button>`).join('')}</div>` + dock(lead()
      ? `<h2>Which category?</h2><p>Ask Discord, then tap the winner.</p><div class="r2">${B('more', 'Three more', 't')}${B('sheet:cats', 'Pick any', 's')}</div>${tools(R.last?.length ? B('sheet:last', 'Last round', 'plain') : '', B('tolobby', 'Back to lobby', 'plain'))}`
      : `<h2>Vote for a category</h2><p>${L} makes the final call.</p>${tools(R.last?.length ? B('sheet:last', 'Last round', 'plain') : '', leave)}`);
  }
  if (R.phase === 'pick') {
    if (R.opts.mode !== 'host') {
      const o = R.myOffers || [], mine = playing() && !R.ready.includes(me()), waiting = R.seats.filter(i => !R.ready.includes(i));
      const calls = lead() ? waiting.filter(i => pl(i)?.m && R.manualCounts?.[i]) : [];
      const fan = i => (i - (o.length - 1) / 2) * 2.2;
      return rib(R.theme) + (mine
        ? `<div class="cats fives">${o.map((c, i) => `<button class="cat" style="background:${HAT[i]};--fan:${fan(i)}deg" data-a="five:${i}"><b class="no">${i + 1}</b>${emo(c.n) ? `<span class="emo">${emo(c.n)}</span>` : ''}<span>${esc(c.n)}</span><small>${esc(c.s)}</small></button>`).join('')}</div>`
        : stage()) + dock(`${mine ? `<h2>Pick one for ${nm(R.picksFor)}</h2>` : `<h2>Waiting for ${waiting.map(nm).join(', ')}</h2>`}${calls.length ? `<div class="calls">${calls.map(id => `<div><b>${nm(id)}'s number</b>${Array.from({ length: R.manualCounts[id] }, (_, i) => B(`call:${i}:${id}`, i + 1, 't')).join('')}${B('fresh:' + id, 'New cards', 'plain')}${B('call:any:' + id, 'Any', 'plain')}</div>`).join('')}</div>` : ''}${tools(mine ? B('fresh', 'New cards', 'plain') + B('sheet:own', 'Type my own', 'plain') : '', lead() ? B('tolobby', 'Back to lobby', 'plain') : leave)}`);
    }
    if (lead()) {
      if (S.hstep === 'cat') return scene(head(0, `<span class="big" id="catc">${esc(S.cat || 'What do they share?')}</span>`, { cls: 'long' })) + dock(`<h2>What do all the characters have in common?</h2><div class="q"><input id="cat" maxlength="60" autocomplete="off" aria-label="Shared category" placeholder="${all()}can't swim" value="${esc(S.cat)}">${B('catidea', 'Ideas', 't')}</div>${B('catnext', 'Next, pick characters', 'go')}${tools(B('tolobby', 'Back to lobby', 'plain'))}`);
      const id = R.seats[S.hi];
      return rib(S.cat) + scene(S.draft.trim() ? cardHead(hue(id), S.draft, '', pic(S.draft)) : head(hue(id), big('?'), { cls: 'back' })) + dock(`<h2>Who is ${nm(id)}?</h2><div class="q"><input id="pickin" maxlength="40" autocomplete="off" aria-label="Character" placeholder="Type any character" value="${esc(S.draft)}">${B('rand', 'Suggest', 't')}</div><div class="r2">${B('sheet:info', 'Add picture', 's')}${B('hlock', S.hi < R.seats.length - 1 ? `Next (${S.hi + 1} of ${R.seats.length})` : 'Deal the round', 'go')}</div>${tools(B('hback', 'Back', 'plain'))}`);
    }
    return rib(R.theme) + stage() + dock(`<h2>${L} is picking your characters</h2>${tools(leave)}`);
  }

  const c = R.claim, over = R.phase === 'done', deals = lead() || R.opts.mode !== 'host';
  const nextB = deals ? B(over || !openNow().length ? 'again' : 'sheet:next', 'Next round', over || !mineOpen() ? 'go' : 't') : '';
  const pals = lead() && R.players.some(p => p.m && openNow().includes(p.id));
  let d;
  if (c) {
    const mine = c.id === me(), can = !mine || lead();
    d = `<h2>${mine ? (can ? 'Say who you are! Were you right?' : 'Say who you are!') : nm(c.id) + ' says they know!'}</h2>${mine ? `<p>${can ? 'Let your friends tell you.' : 'Your friends are deciding.'}</p>` : `<p>They are <b>${esc(R.cards[c.id]?.n)}</b>. Did they get it?</p>`}${can ? `<div class="r2">${B('judge:1', mine ? 'Yes, I got it!' : 'They got it!', 'y')}${B('judge:0', 'Nope', 'n')}</div>` : ''}${mine || lead() ? `<div class="r4">${B('unclaim', 'Cancel', 'plain')}</div>` : ''}`;
  } else if (over) {
    d = `<h2>${R.order.length ? nm(R.order[0]) + (R.seats.length > 2 ? ' got it first!' : ' guessed it!') : "Here's who everyone was"}</h2>${nextB || `<p>${L} draws the next round.</p>`}`;
  } else {
    d = `${mineOpen() ? '' : `<h2>${solved(me()) ? `You got it ${place(me())}! Help the others.` : 'Help them guess!'}</h2>`}<div class="${pals || (mineOpen() && nextB) ? 'r2' : ''}">${pals ? B('sheet:got', 'Someone got it!', 'go') : (mineOpen() ? B('claim', 'I guessed mine!', 'go') : '')}${nextB}</div>${R.seats.length && !R.order.length && lead() ? '<p>Bad card? Tap that jester to swap it.</p>' : ''}`;
  }
  return rib(R.theme) + stage() + dock(d + (c ? '' : tools(over ? B('sheet:board', 'Scoreboard', 'plain') : (playing() ? B('sheet:notes', 'Notes', 'plain') : ''), !over && lead() && R.opts.mode !== 'host' ? B('recat', 'New category', 'plain') : '', R.canUndo ? B('undo', 'Undo', 'plain') : '', S.hideMe && playing() ? B('hideme', 'Show me', 'plain') : '', B('sheet:more', 'More', 'plain'))));
};

// ---- Rendering loop
const draw = () => {
  const a = document.activeElement, f = a?.id;
  const sel = /INPUT|TEXTAREA/.test(a?.tagName) ? [a.selectionStart, a.selectionEnd] : null;
  const sc = $('.sheet')?.scrollTop;
  app.style.setProperty('--now', -performance.now() / 1000 + 's');
  app.innerHTML = S.mode === 'one' ? oneView() : ((R ? roomView() : front()) + sheets());
  if (sc && $('.sheet')) $('.sheet').scrollTop = sc;
  fit();
  updateSpotlight();
  const n = f && document.getElementById(f);
  if (n) { n.focus({ preventScroll: true }); if (sel && n.setSelectionRange) try { n.setSelectionRange(...sel); } catch {} }
};

const fit = () => {
  const g = $('.stage'); if (!g) return;
  const n = g.children.length;
  const w = g.clientWidth - 2 * parseFloat(getComputedStyle(g).paddingLeft);
  const h = g.clientHeight - 14;
  const size = c => Math.min((w - (c - 1) * 8) / c, (h / Math.ceil(n / c) - 8) / 1.24);
  let best = 60;
  for (let c = 1; c <= n; c++) best = Math.max(best, size(c));
  if (size(n) > best * 0.72) best = size(n);
  g.style.setProperty('--w', Math.floor(Math.min(best, 460)) + 'px');
};
addEventListener('resize', () => { fit(); updateSpotlight(); });

const antics = [
  [{ transform: 'none' }, { transform: 'translateY(-22%) scale(.96,1.06)' }, { transform: 'scale(1.08,.88)' }, { transform: 'none' }],
  [{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg)' }, { transform: 'rotate(16deg)' }, { transform: 'rotate(0)' }],
  [{ transform: 'scaleX(1)' }, { transform: 'scaleX(-1)' }, { transform: 'scaleX(-1)' }, { transform: 'scaleX(1)' }],
  [{ transform: 'none' }, { transform: 'scale(1.1,.8)' }, { transform: 'translateY(-35%) rotate(360deg)' }, { transform: 'rotate(360deg)' }]
];
setInterval(() => {
  const a = document.querySelectorAll('.stage .head:not(.claimer)');
  if (!a.length || busy || document.hidden || S.sheet || R?.claim || calm) return;
  const h = a[Math.random() * a.length | 0], k = Math.random() * antics.length | 0;
  move(h.querySelector(k === 2 ? 'svg' : '.bob'), antics[k], k === 2 ? 1100 : 800, { easing: 'ease-in-out' });
}, 1900);

const enter = () => {
  if (S.mode === 'one') return oneEnter();
  move($('.dock'), [{ transform: 'translateY(110%)' }, { transform: 'translateY(-4%)', offset: 0.7 }, { transform: 'none' }], 460);
  document.querySelectorAll('.scene .head,.stage .head').forEach((h, i) => move(h, [{ transform: 'translateY(90%)' }, { transform: 'translateY(-4%) scale(.97,1.05)', offset: 0.6 }, { transform: 'none' }], 540, { delay: i * 65, fill: 'backwards' }));
  if (R?.phase === 'play') document.querySelectorAll('.stage .tag').forEach((t, i) => slap(t, 420 + i * 130));
  else if (!R || R.phase === 'pick') slap($('.tag'), 360);
  else if (R.phase === 'vote') document.querySelectorAll('.cat').forEach((t, i) => flip(t, 280 + i * 140));
  if (R?.phase === 'play') move($('.rib'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1.08)', offset: 0.7 }, { transform: 'none' }], 480, { delay: 180, fill: 'backwards' });
};

const curtain = () => {
  if (calm) { draw(); enter(); return; }
  if (busy) { pend = curtain; return; }
  busy = true;
  const c = document.body.classList;
  c.add('front');
  snd.curtain();
  setTimeout(() => c.add('shut'), 20);
  setTimeout(() => { $('#toast').hidden = true; draw(); c.remove('shut'); enter(); }, 470);
  setTimeout(() => { c.remove('front'); busy = false; const p = pend; pend = null; p?.(); }, 900);
};
const redraw = () => { if (busy) pend ??= draw; else draw(); };

oneInit({
  exit: () => { S.mode = 'online'; S.sheet = ''; curtain(); },
  curtain,
  draw
});

// ---- Action dispatch
const themes = () => [...Object.values(T).map(t => all() + t[0]), ...W.map((_, i) => all() + from(i))];
const themePool = t => {
  t = t.replace(/^you (all|both) /i, '').toLowerCase();
  const k = Object.keys(T).find(x => T[x][0] === t);
  const w = W.findIndex((_, i) => t === from(i).toLowerCase());
  return C.filter(c => (k ? c.g.includes(k) : w < 0 || c.w === w));
};

const go = async (k, v) => {
  unlockAudio();
  if (k === 'mute') { setMuted(!isMuted()); return draw(); }
  if (['file', 'files', 'dir'].includes(k)) { $('#' + k).click(); return; }
  if (k === 'names') {
    const t = missingPics().map(c => c.n).join('\n');
    navigator.clipboard?.writeText(t).then(() => { const m = $('#bulkmsg'); if (m) m.textContent = 'Copied. Paste the list anywhere.'; }, () => { const m = $('#bulkmsg'); if (m) m.textContent = 'Your browser blocked copying.'; });
    return;
  }
  if (S.mode === 'one') return oneGo(k, v);
  if (k === 'honk') { snd.honk(); boing(); return; }
  if (busy) return;
  snd.tap();

  if (k === 'one') { S.mode = 'one'; S.sheet = ''; return curtain(); }
  if (k === 'sheet') { S.sheet = v; S.filter = ''; if (!v) clearBulkNote(); if (v === 'settings' || v === 'ours') refreshGroup(); draw(); move($('.sheet'), [{ transform: 'translateY(100%)' }, { transform: 'none' }], 280); return; }
  if (k === 'cancelname') { S.naming = false; S.name = person?.name || ''; S.err = ''; return draw(); }
  if (k === 'useinvite') {
    const rawIn = S.inviteDraft.trim();
    let tok = rawIn, roomCode = '';
    try {
      const u = new URL(rawIn);
      tok = u.searchParams.get('invite') || rawIn;
      roomCode = (u.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z2-9]/g, '');
    } catch {}
    if (!tok || tok.length < 8) { shake(); return toast('Paste the full invite link from Discord.'); }
    S.invite = tok;
    mem.set('gyc-invite', tok);
    if (roomCode.length === 5) S.join = roomCode;
    S.sheet = '';
    return connectGroup();
  }
  if (k === 'naming') { S.naming = true; draw(); $('#name')?.focus(); return; }
  if (k === 'setname') {
    const n = lim(S.name, 16);
    if (!n) { $('#name')?.focus(); return shake(); }
    const { ok, data } = await api('/api/group/register', { method: 'POST', body: JSON.stringify({ name: n, deviceToken: S.token }) });
    if (!ok) { S.err = data.error || 'Could not save your name.'; draw(); return shake(); }
    if (data.deviceToken) { S.token = data.deviceToken; mem.set('gyc-device', S.token); }
    S.err = ''; S.naming = false; mem.set('gyc-name', data.me.name);
    applyGroup(data);
    auth = 'ready';
    draw();
    const pending = S.join || mem.get('gyc-room') || '';
    if (/^[A-Z2-9]{5}$/.test(pending)) enterRoom(pending);
    return;
  }
  if (k === 'new') {
    const { ok, data } = await api('/api/rooms', { method: 'POST', body: JSON.stringify({ opts: savedOpts() }) });
    if (!ok) { S.err = data.error || "Couldn't make a room. Try again."; draw(); return shake(); }
    return enterRoom(data.code);
  }
  if (k === 'open') return enterRoom(v);
  if (k === 'join') {
    const c = S.join.toUpperCase().replace(/[^A-Z2-9]/g, '');
    if (c.length !== 5) { S.err = 'A room code is five letters and numbers.'; draw(); return shake(); }
    return enterRoom(c);
  }
  if (!R) return;

  if (k === 'copylink') return copyText(inviteUrl(S.code), 'Invite link copied for Discord!');
  if (k === 'leave') {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ t: 'drop' }));
      setTimeout(() => leaveLocal(''), 60);
      return;
    }
    return leaveLocal('');
  }
  if (k === 'who') { S.who = v; S.sheet = 'who'; return draw(); }
  if (k === 'rename') {
    const n = lim($('#rename').value, 16);
    if (n) {
      S.sheet = '';
      if (v === me()) { mem.set('gyc-name', n); S.name = n; }
      send({ t: 'rename', id: v, name: n });
      draw();
    }
    return;
  }
  if (k === 'add') { const n = lim(S.add, 16); if (!n) { $('#add')?.focus(); return shake(); } S.add = ''; send({ t: 'add', name: n }); draw(); $('#add')?.focus(); return; }
  if (k === 'lead' || k === 'drop') { S.sheet = ''; send({ t: k, id: v }); return draw(); }
  if (k === 'hideme') { S.hideMe = !S.hideMe; mem.set('gyc-hideme', S.hideMe ? '1' : '0'); S.sheet = ''; draw(); return toast(S.hideMe ? 'Your jester is hidden on your screen. Tap Show me to bring it back.' : 'Your jester is back.'); }
  if (k === 'swap' || k === 'never') {
    const n = v === me() ? null : R.cards[v]?.n;
    S.sheet = '';
    draw();
    return send({ t: k, id: v, n, round: R.round });
  }
  if (k === 'recat') { S.sheet = ''; draw(); return send({ t: 'recat', round: R.round }); }
  if (k === 'vote') return send({ t: 'vote', key: v });
  if (k === 'more') return send({ t: 'more' });
  if (k === 'choose') { S.sheet = ''; S.filter = ''; return send({ t: 'choose', key: v, round: R.round }); }
  if (k === 'next!') { S.sheet = ''; return send({ t: 'again', round: R.round }); }
  if (k === 'pts') return send({ t: 'points', id: S.who, by: +v });
  if (k === 'cats') { saveOpts({ thread: v !== 'none', vote: v === 'vote' }); return send({ t: 'opts', o: { thread: v !== 'none', vote: v === 'vote' } }); }
  if (k === 'src') { const no = R.opts.no || [], o = { no: no.includes(v) ? no.filter(x => x !== v) : [...no, v] }; saveOpts(o); return send({ t: 'opts', o }); }
  if (k === 'saveours') {
    const a = $('#ours').value.split('\n').map(l => { const [n, ...r] = l.split(/\s+-\s+/); return { n: lim(n, 40), s: lim(r.join(' - '), 40) }; }).filter(c => c.n).slice(0, 400);
    const { ok, data } = await api('/api/group/ours', { method: 'POST', body: JSON.stringify({ cards: a }) });
    if (!ok) return toast(data.error || "That didn't save. Try again.");
    ours = data.ours; setOurs(ours); S.ours = null; S.sheet = 'settings'; draw();
    return toast(ours.length + (ours.length === 1 ? ' card saved.' : ' cards saved.'));
  }
  if (k === 'mode') { saveOpts({ mode: v }); return send({ t: 'opts', o: { mode: v } }); }
  if (k === 'opt') { const o = { [v]: !R.opts[v] }; saveOpts(o); return send({ t: 'opts', o }); }
  if (k === 'w') { const idx = +v, w = R.opts.worlds, o = { worlds: w.includes(idx) ? w.filter(x => x !== idx) : [...w, idx] }; if (o.worlds.length) saveOpts(o); return send({ t: 'opts', o }); }
  if (k === 'tolobby') return send({ t: 'lobby' });
  if (['start', 'again', 'undo', 'unclaim', 'end'].includes(k)) { S.sheet = ''; return send({ t: k, round: R.round }); }
  if (k === 'giveup') { S.sheet = ''; return send({ t: k, id: v }); }
  if (k === 'claim') return send({ t: k });
  if (k === 'mark') return send({ t: 'got', id: v, round: R.round });
  if (k === 'five') {
    if (pickingFive) return;
    pickingFive = true;
    const btn = document.querySelector(`[data-a="five:${v}"]`);
    if (btn) launch(btn);
    setTimeout(() => { pickingFive = false; send({ t: 'pick', i: +v, round: R.round }); }, calm ? 0 : 180);
    return;
  }
  if (k === 'call') { const j = v.indexOf(':'), i = v.slice(0, j); return send({ t: 'pick', id: v.slice(j + 1), i: i === 'any' ? i : +i, round: R.round }); }
  if (k === 'fresh') return send({ t: 'five', id: v, round: R.round });
  if (k === 'got') { S.sheet = ''; draw(); return send({ t: k, id: v, round: R.round }); }
  if (k === 'tap') {
    if (['play', 'done'].includes(R.phase) && (R.cards[v] || (v === me() && R.phase === 'play' && openNow().includes(v)))) {
      S.who = v; S.sheet = 'card'; draw(); move($('.sheet'), [{ transform: 'translateY(100%)' }, { transform: 'none' }], 280); return;
    }
    if (R.phase === 'lobby' || R.phase === 'play') { S.who = v; S.sheet = 'who'; draw(); return; }
    snd.honk(); boing(document.querySelector(`.head[data-id="${CSS.escape(v)}"]`)); return;
  }
  if (k === 'judge') return send({ t: 'judge', ok: v === '1', id: R.claim?.id });
  if (k === 'rand') {
    const taken = Object.values(S.hpicks).map(x => x.n), p = themePool(R.opts.mode === 'host' ? S.cat : R.theme).filter(c => c.n !== S.draft && !taken.includes(c.n));
    S.draft = (p.length ? p : C)[Math.random() * (p.length || C.length) | 0].n;
    draw(); return flip($('.tag'));
  }
  if (k === 'lock') { const n = S.draft.trim(); if (!n) { $('#ownin')?.focus(); return; } S.draft = ''; S.sheet = ''; draw(); return send({ t: 'pick', n, round: R.round }); }
  if (k === 'catidea') { const p = themes().filter(t => t !== S.cat); S.cat = p[Math.random() * p.length | 0]; draw(); return flip($('.tag')); }
  if (k === 'catnext') { S.hstep = 'who'; S.hi = 0; S.draft = S.hpicks[R.seats[0]]?.n || ''; draw(); return slap($('.tag')); }
  if (k === 'hback' || k === 'hlock') {
    const id = R.seats[S.hi], n = S.draft.trim();
    S.sheet = '';
    if (k === 'hlock' && !n) { $('#pickin')?.focus(); return shake(); }
    if (n) S.hpicks[id] = { n };
    if (k === 'hback') { if (S.hi) S.hi--; else S.hstep = 'cat'; }
    else if (S.hi < R.seats.length - 1) S.hi++;
    else { send({ t: 'host', theme: S.cat, cards: Object.fromEntries(Object.entries(S.hpicks).map(([k, x]) => [k, x.n])) }); return; }
    S.draft = S.hpicks[R.seats[S.hi]]?.n || '';
    draw(); slap($('.tag'));
  }
};

// ---- Events
app.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a, i = a.indexOf(':');
  go(i < 0 ? a : a.slice(0, i), i < 0 ? undefined : a.slice(i + 1));
});

app.addEventListener('input', e => {
  if (S.mode === 'one') return oneInput(e);
  const i = e.target.id, v = e.target.value;
  if (i === 'name') { S.name = v; const t = $('.tag'); if (t) { t.className = 'tag ' + (v.length > 13 ? 'long' : ''); t.innerHTML = big(v || 'Your name?'); } }
  else if (i === 'add') S.add = v;
  else if (i === 'ownin') S.draft = v;
  else if (i === 'notes') mem.set(notesKey(), v);
  else if (i === 'ours') S.ours = v;
  else if (i === 'invlink') S.inviteDraft = v;
  else if (i === 'filter') { S.filter = v; draw(); }
  else if (i === 'join') S.join = v;
  else if (i === 'cat') { S.cat = v; const c = $('#catc'); if (c) c.textContent = v || 'What do they share?'; }
  else if (i === 'pickin') {
    S.draft = v;
    const t = $('.tag');
    if (t) {
      const u = v.trim() ? pic(v) : '';
      const e = v.trim() && !u ? emo(v) : '';
      t.className = 'tag ' + (v.trim() ? (v.length > 13 ? 'long ' : '') + (u || e ? 'pic' : '') : 'back');
      t.innerHTML = `${u ? `<img src="${esc(u)}" alt="${esc(v)}">` : e ? `<span class="emo" aria-hidden="true">${e}</span>` : ''}${big(v || '?')}`;
    }
  }
});

addEventListener('keydown', e => {
  if (S.mode === 'one') return oneKey(e);
  const id = e.target.id;
  if (e.target.matches?.('.head') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return e.target.click(); }
  if (e.key === 'Escape' && S.sheet) return go('sheet', '');
  if (e.target.tagName === 'INPUT' && e.key === 'Enter') {
    if (id === 'rename') return $('[data-a^="rename:"]')?.click();
    const k = { name: 'setname', join: 'join', add: 'add', pickin: 'hlock', ownin: 'lock', cat: 'catnext', invlink: 'useinvite' }[id];
    if (k) go(k);
  }
});

$('#file').addEventListener('change', e => { const f = e.target.files[0]; if (f) addPic(f); e.target.value = ''; });
for (const id of ['files', 'dir']) {
  $('#' + id).addEventListener('change', e => {
    const fs = [...e.target.files];
    e.target.value = '';
    bulkImport(fs, () => { if ((S.mode === 'one' ? oneSheet() : S.sheet) === 'bulk') draw(); });
  });
}
const imgOf = d => [...(d?.files || [])].find(f => f.type.startsWith('image/'));
addEventListener('paste', e => {
  if (!target()) return;
  const f = imgOf(e.clipboardData);
  if (f) { e.preventDefault(); addPic(f); }
  else if (!/INPUT|TEXTAREA/.test(e.target.tagName)) { const m = $('#picmsg'); if (m) m.textContent = 'That was text or a link. Use Copy image, then paste again.'; }
});
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault();
  const fs = [...e.dataTransfer.files];
  if (S.mode === 'one' ? oneSheet() === 'bulk' : (!R || S.sheet === 'bulk' || R.phase === 'lobby')) {
    if (fs.length) {
      if (S.mode === 'one') oneGo('sheet', 'bulk');
      else if (S.sheet !== 'bulk') { S.sheet = 'bulk'; draw(); }
      bulkImport(fs, () => { if ((S.mode === 'one' ? oneSheet() : S.sheet) === 'bulk') draw(); });
    }
    return;
  }
  const f = imgOf(e.dataTransfer);
  if (f && target()) addPic(f);
});

draw();
enter();
loadPics(() => { if (!busy && document.activeElement?.tagName !== 'INPUT') draw(); offerPics(); });
if (S.invite) connectGroup();
