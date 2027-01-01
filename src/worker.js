import { DurableObject } from 'cloudflare:workers';
import { setOurs, norm } from '../public/deck.js';
import { acts, newRoom, lim, sees, inRound, pickTarget, tally, freshen } from '../public/engine.js';

const CODE_RE = /^[A-Z2-9]{5}$/;
const PIC_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 12 * 3600 * 1000;
const ROOM_LIST_MS = 3 * 3600 * 1000;
const MAX_WS_BYTES = 80 * 1024;
const MAX_PIC_LEN = 60000;
const DEAL_ACTS = new Set(['start', 'choose', 'recat', 'again', 'swap', 'never', 'five', 'pick', 'host']);
const enc = new TextEncoder();

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });

const randomHex = bytes => {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, b => b.toString(16).padStart(2, '0')).join('');
};

const randomCode = () =>
  Array.from({ length: 5 }, () => ALPHA[crypto.getRandomValues(new Uint8Array(1))[0] & 31]).join('');

const sha256Bytes = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(s || ''))));
const sha256Hex = async s =>
  Array.from(await sha256Bytes(s), b => b.toString(16).padStart(2, '0')).join('');

async function checkInvite(req, env, url) {
  const secret = env.GROUP_INVITE_TOKEN;
  if (!secret || typeof secret !== 'string' || secret.length < 8) return { ok: false, status: 500, error: 'Server invite token is not configured.' };
  const isWs = url.pathname.startsWith('/ws/');
  const got = req.headers.get('x-invite-token') || (isWs ? url.searchParams.get('invite') : '') || '';
  if (!got) return { ok: false, status: 403, error: 'Invite link required for online rooms.' };
  const [a, b] = await Promise.all([sha256Bytes(got), sha256Bytes(secret)]);
  return crypto.subtle.timingSafeEqual(a, b)
    ? { ok: true }
    : { ok: false, status: 403, error: 'That invite link is not valid.' };
}

const hubStub = env => env.GROUP_HUB.get(env.GROUP_HUB.idFromName('main'));
const roomStub = (env, code) => env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));

async function verifyDevice(req, env, url) {
  const isWs = url.pathname.startsWith('/ws/');
  const token = req.headers.get('x-device-token') || (isWs ? url.searchParams.get('token') : '') || '';
  if (!token || token.length < 16 || token.length > 128) return null;
  const res = await hubStub(env).fetch('https://hub/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token })
  });
  if (!res.ok) return null;
  return res.json();
}

const readJson = async (req, limit = 65536) => {
  const text = await req.text();
  if (text.length > limit) throw new Error('too-large');
  return text ? JSON.parse(text) : {};
};

const roomView = (d, you) => {
  const seats = inRound(d);
  const cards = {};
  if (d.phase === 'play' || d.phase === 'done') {
    for (const id of seats) cards[id] = sees(d, you, id) ? d.cards[id] || null : null;
  }
  const manualCounts = {};
  if (d.phase === 'pick' && d.opts.mode === 'pick') {
    for (const p of d.players) {
      if (p.m && d.offers?.[p.id]) manualCounts[p.id] = d.offers[p.id].length;
    }
  }
  return {
    v: d.v,
    code: d.code,
    rev: d.rev || 0,
    phase: d.phase,
    round: d.round,
    leader: d.leader,
    first: d.first || '',
    opts: d.opts,
    players: d.players,
    seats,
    order: d.order || [],
    out: d.out || [],
    cards,
    ready: Object.keys(d.picks || {}),
    myOffers: d.phase === 'pick' ? d.offers?.[you] || [] : [],
    manualCounts,
    theme: d.theme || '',
    claim: d.claim || null,
    canUndo: !!d.undo,
    rp: d.rp || {},
    last: d.last || [],
    vote: d.vote || null,
    ev: d.ev || { k: 'new', n: 0 },
    picksFor: d.phase === 'pick' && d.opts.mode === 'pick' && seats.includes(you) ? pickTarget(d, you) : null,
    you
  };
};

const scoreDelta = (a, b) => {
  const out = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!/^[\w-]{1,80}$/.test(id)) continue;
    const pts = (b[id]?.pts || 0) - (a[id]?.pts || 0);
    const wins = (b[id]?.wins || 0) - (a[id]?.wins || 0);
    const rounds = (b[id]?.rounds || 0) - (a[id]?.rounds || 0);
    if (pts || wins || rounds) out[id] = { name: b[id]?.name || a[id]?.name || 'Player', pts, wins, rounds };
  }
  return out;
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/') && !url.pathname.startsWith('/ws/')) {
      return env.ASSETS.fetch(req);
    }

    const inv = await checkInvite(req, env, url);
    if (!inv.ok) return json({ error: inv.error }, inv.status);

    try {
      const hub = hubStub(env);
      const { pathname } = url;

      if (pathname === '/api/group/hello' && req.method === 'POST') {
        const body = await readJson(req, 4096).catch(() => ({}));
        const token = req.headers.get('x-device-token') || body.deviceToken || '';
        return hub.fetch('https://hub/hello', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token })
        });
      }

      if (pathname === '/api/group/register' && req.method === 'POST') {
        const body = await readJson(req, 4096);
        const token = req.headers.get('x-device-token') || body.deviceToken || '';
        return hub.fetch('https://hub/register', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: body.name, token })
        });
      }

      if (pathname === '/api/group/ours' && req.method === 'POST') {
        const me = await verifyDevice(req, env, url);
        if (!me) return json({ error: 'Please set your player name first.' }, 401);
        const body = await readJson(req, 65536);
        return hub.fetch('https://hub/ours', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ cards: body.cards })
        });
      }

      if (pathname === '/api/rooms' && req.method === 'POST') {
        const me = await verifyDevice(req, env, url);
        if (!me) return json({ error: 'Please set your player name first.' }, 401);
        const body = await readJson(req, 16384);
        const resv = await hub.fetch('https://hub/reserve-room', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ leaderId: me.id, leaderName: me.name })
        });
        if (!resv.ok) return resv;
        const { code } = await resv.json();
        const init = await roomStub(env, code).fetch('https://room/init', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ code, leader: { id: me.id, name: me.name }, opts: body.opts || {} })
        });
        if (!init.ok) {
          await hub.fetch('https://hub/room-delete', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ code })
          });
          return json({ error: 'Could not create room.' }, 500);
        }
        return json({ code });
      }

      const wsMatch = pathname.match(/^\/ws\/room\/([A-Za-z0-9]{5})$/);
      if (wsMatch) {
        const code = wsMatch[1].toUpperCase();
        if (!CODE_RE.test(code)) return json({ error: 'Invalid room code.' }, 400);
        const me = await verifyDevice(req, env, url);
        if (!me) return json({ error: 'Please set your player name first.' }, 401);
        const headers = new Headers(req.headers);
        headers.set('x-player-id', me.id);
        headers.set('x-player-name', encodeURIComponent(me.name));
        return roomStub(env, code).fetch(new Request('https://room/ws', { headers }));
      }

      const snapMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{5})$/);
      if (snapMatch && req.method === 'GET') {
        const code = snapMatch[1].toUpperCase();
        if (!CODE_RE.test(code)) return json({ error: 'Invalid room code.' }, 400);
        const me = await verifyDevice(req, env, url);
        if (!me) return json({ error: 'Please set your player name first.' }, 401);
        return roomStub(env, code).fetch('https://room/snapshot', {
          headers: { 'x-player-id': me.id }
        });
      }

      const picMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{5})\/pic$/);
      if (picMatch && req.method === 'POST') {
        const code = picMatch[1].toUpperCase();
        if (!CODE_RE.test(code)) return json({ error: 'Invalid room code.' }, 400);
        const me = await verifyDevice(req, env, url);
        if (!me) return json({ error: 'Please set your player name first.' }, 401);
        const body = await readJson(req, 80000);
        return roomStub(env, code).fetch('https://room/pic', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-player-id': me.id },
          body: JSON.stringify(body)
        });
      }

      return json({ error: 'Not found.' }, 404);
    } catch (err) {
      if (err?.message === 'too-large') return json({ error: 'Request too large.' }, 413);
      return json({ error: 'Request failed.' }, 400);
    }
  }
};

export class GroupHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS people (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        pts INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        rounds INTEGER NOT NULL DEFAULT 0,
        skip_json TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        leader_id TEXT NOT NULL,
        leader_name TEXT NOT NULL,
        player_count INTEGER NOT NULL,
        phase TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meta (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      );
    `);
  }

  publicPeople() {
    return this.sql
      .exec('SELECT id, name, pts, wins, rounds FROM people ORDER BY pts DESC, wins DESC, name ASC LIMIT 100')
      .toArray();
  }

  publicRooms() {
    const cutoff = Date.now() - ROOM_LIST_MS;
    this.sql.exec('DELETE FROM rooms WHERE updated_at < ?', cutoff);
    return this.sql
      .exec('SELECT code, leader_id AS leader, leader_name AS leaderName, player_count AS count, phase, updated_at AS t FROM rooms ORDER BY updated_at DESC LIMIT 8')
      .toArray();
  }

  ours() {
    const row = this.sql.exec("SELECT v FROM meta WHERE k = 'ours'").toArray()[0];
    if (!row) return [];
    try {
      const list = JSON.parse(row.v);
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  skipsMap() {
    const out = {};
    for (const r of this.sql.exec('SELECT id, skip_json FROM people').toArray()) {
      try {
        const arr = JSON.parse(r.skip_json);
        if (Array.isArray(arr) && arr.length) out[r.id] = arr;
      } catch {}
    }
    return out;
  }

  async findByToken(token) {
    if (!token || typeof token !== 'string' || token.length < 16) return null;
    const h = await sha256Hex(token);
    return this.sql
      .exec('SELECT id, name, pts, wins, rounds FROM people WHERE token_hash = ?', h)
      .toArray()[0] || null;
  }

  async fetch(req) {
    const { pathname } = new URL(req.url);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

    if (pathname === '/hello') {
      const me = await this.findByToken(body.token);
      return json({ me, people: this.publicPeople(), rooms: this.publicRooms(), ours: this.ours() });
    }

    if (pathname === '/verify') {
      const me = await this.findByToken(body.token);
      return me ? json(me) : json({ error: 'unauthorized' }, 401);
    }

    if (pathname === '/register') {
      const name = lim(body.name, 16);
      if (!name) return json({ error: 'Pick a player name.' }, 400);
      const existing = await this.findByToken(body.token);
      const all = this.sql.exec('SELECT id, name FROM people').toArray();
      if (all.some(p => p.id !== existing?.id && norm(p.name) === norm(name))) {
        return json({ error: 'Someone already plays as ' + name + '. Pick another name.' }, 409);
      }
      if (existing) {
        this.sql.exec('UPDATE people SET name = ?, updated_at = ? WHERE id = ?', name, Date.now(), existing.id);
        const me = { ...existing, name };
        return json({ me, people: this.publicPeople(), rooms: this.publicRooms(), ours: this.ours() });
      }
      const id = 'p-' + crypto.randomUUID().slice(0, 12);
      const deviceToken = randomHex(24);
      const hash = await sha256Hex(deviceToken);
      this.sql.exec(
        'INSERT INTO people (id, name, token_hash, pts, wins, rounds, skip_json, updated_at) VALUES (?, ?, ?, 0, 0, 0, ?, ?)',
        id,
        name,
        hash,
        '[]',
        Date.now()
      );
      return json({
        me: { id, name, pts: 0, wins: 0, rounds: 0 },
        deviceToken,
        people: this.publicPeople(),
        rooms: this.publicRooms(),
        ours: this.ours()
      });
    }

    if (pathname === '/rename') {
      const id = String(body.id || '');
      const name = lim(body.name, 16);
      if (!id || !name) return json({ ok: false });
      const row = this.sql.exec('SELECT id FROM people WHERE id = ?', id).toArray()[0];
      if (!row) return json({ ok: false });
      const all = this.sql.exec('SELECT id, name FROM people').toArray();
      if (all.some(p => p.id !== id && norm(p.name) === norm(name))) return json({ ok: false });
      this.sql.exec('UPDATE people SET name = ?, updated_at = ? WHERE id = ?', name, Date.now(), id);
      return json({ ok: true, people: this.publicPeople() });
    }

    if (pathname === '/ours') {
      const raw = Array.isArray(body.cards) ? body.cards : [];
      const clean = raw
        .map(c => ({ n: lim(c?.n, 40), s: lim(c?.s, 40) }))
        .filter(c => c.n)
        .slice(0, 400);
      this.sql.exec("INSERT INTO meta (k, v) VALUES ('ours', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", JSON.stringify(clean));
      return json({ ours: clean });
    }

    if (pathname === '/deal-context') {
      return json({ skips: this.skipsMap(), ours: this.ours() });
    }

    if (pathname === '/reserve-room') {
      const cutoff = Date.now() - ROOM_LIST_MS;
      this.sql.exec('DELETE FROM rooms WHERE updated_at < ?', cutoff);
      let code = '';
      for (let i = 0; i < 20; i++) {
        const c = randomCode();
        if (!this.sql.exec('SELECT code FROM rooms WHERE code = ?', c).toArray().length) {
          code = c;
          break;
        }
      }
      if (!code) return json({ error: 'Could not allocate room code.' }, 503);
      this.sql.exec(
        'INSERT INTO rooms (code, leader_id, leader_name, player_count, phase, updated_at) VALUES (?, ?, ?, 1, ?, ?)',
        code,
        String(body.leaderId || ''),
        lim(body.leaderName, 16) || 'Player',
        'lobby',
        Date.now()
      );
      return json({ code });
    }

    if (pathname === '/room-update') {
      const code = String(body.code || '');
      if (!CODE_RE.test(code)) return json({ ok: false });
      this.sql.exec(
        `INSERT INTO rooms (code, leader_id, leader_name, player_count, phase, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET leader_id=excluded.leader_id, leader_name=excluded.leader_name,
         player_count=excluded.player_count, phase=excluded.phase, updated_at=excluded.updated_at`,
        code,
        String(body.leaderId || ''),
        lim(body.leaderName, 16) || 'Player',
        Math.max(0, body.count | 0),
        lim(body.phase, 16) || 'lobby',
        Date.now()
      );
      return json({ ok: true });
    }

    if (pathname === '/room-delete') {
      const code = String(body.code || '');
      if (CODE_RE.test(code)) this.sql.exec('DELETE FROM rooms WHERE code = ?', code);
      return json({ ok: true });
    }

    if (pathname === '/score') {
      const deltas = body.deltas && typeof body.deltas === 'object' ? body.deltas : {};
      const now = Date.now();
      for (const [id, d] of Object.entries(deltas)) {
        if (!/^[\w-]{1,80}$/.test(id)) continue;
        const row = this.sql.exec('SELECT pts, wins, rounds FROM people WHERE id = ?', id).toArray()[0];
        if (!row) continue; // Manual/guest seats only exist inside the room.
        const pts = Math.max(0, row.pts + (Number(d.pts) || 0));
        const wins = Math.max(0, row.wins + (Number(d.wins) || 0));
        const rounds = Math.max(0, row.rounds + (Number(d.rounds) || 0));
        this.sql.exec('UPDATE people SET pts = ?, wins = ?, rounds = ?, updated_at = ? WHERE id = ?', pts, wins, rounds, now, id);
      }
      return json({ ok: true, people: this.publicPeople() });
    }

    if (pathname === '/skip') {
      const id = String(body.id || '');
      const cardName = lim(body.cardName, 40);
      if (!/^[\w-]{1,80}$/.test(id) || !cardName) return json({ ok: false });
      const row = this.sql.exec('SELECT skip_json FROM people WHERE id = ?', id).toArray()[0];
      if (!row) return json({ ok: false });
      let arr = [];
      try { arr = JSON.parse(row.skip_json); } catch {}
      if (!Array.isArray(arr)) arr = [];
      if (!arr.includes(cardName)) {
        arr = [...arr, cardName].slice(-400);
        this.sql.exec('UPDATE people SET skip_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(arr), Date.now(), id);
      }
      return json({ ok: true });
    }

    return json({ error: 'Not found.' }, 404);
  }
}

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        doc TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pics (
        k TEXT PRIMARY KEY,
        round INTEGER NOT NULL,
        target_id TEXT NOT NULL,
        data TEXT NOT NULL
      );
    `);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  load() {
    const row = this.sql.exec('SELECT doc FROM state WHERE id = 1').toArray()[0];
    return row ? JSON.parse(row.doc) : null;
  }

  save(doc) {
    this.sql.exec(
      'INSERT INTO state (id, doc) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET doc = excluded.doc',
      JSON.stringify(doc)
    );
  }

  picsFor(s, uid) {
    const out = {};
    for (const r of this.sql.exec('SELECT k, target_id, data FROM pics WHERE round = ?', s.round).toArray()) {
      if (sees(s, uid, r.target_id)) out[r.k] = r.data;
    }
    return out;
  }

  broadcast(s) {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment();
      const uid = att?.uid;
      if (!uid) continue;
      try {
        ws.send(JSON.stringify({ type: 'state', room: roomView(s, uid), pics: this.picsFor(s, uid) }));
      } catch {}
    }
  }

  async syncHubRoom(s) {
    const leader = s.players.find(p => p.id === s.leader);
    await hubStub(this.env).fetch('https://hub/room-update', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        code: s.code,
        leaderId: s.leader,
        leaderName: leader?.name || 'Player',
        count: s.players.length,
        phase: s.phase
      })
    }).catch(() => {});
  }

  async destroyRoom(code, reason = 'That room has closed.') {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(JSON.stringify({ type: 'closed', msg: reason }));
        ws.close(1000, 'room closed');
      } catch {}
    }
    await this.ctx.storage.deleteAlarm().catch(() => {});
    await this.ctx.storage.deleteAll();
    if (code) {
      await hubStub(this.env).fetch('https://hub/room-delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code })
      }).catch(() => {});
    }
  }

  async alarm() {
    const s = this.load();
    await this.destroyRoom(s?.code, 'That room expired after sitting idle.');
  }

  async fetch(req) {
    const { pathname } = new URL(req.url);

    if (pathname === '/init' && req.method === 'POST') {
      const { code, leader, opts } = await req.json();
      const doc = newRoom(code, { id: leader.id, name: lim(leader.name, 16) || 'Player' }, opts || {});
      doc.rev = 1;
      doc.t = Date.now();
      this.save(doc);
      await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
      return json({ ok: true });
    }

    if (pathname === '/snapshot') {
      const uid = req.headers.get('x-player-id') || '';
      const s = this.load();
      if (!s) return json({ error: 'That room isn\'t open. Check the code.' }, 404);
      const member = s.players.some(p => p.id === uid);
      if (!member) {
        return json({ exists: true, member: false, code: s.code, phase: s.phase, count: s.players.length });
      }
      return json({ exists: true, member: true, room: roomView(s, uid), pics: this.picsFor(s, uid) });
    }

    if (pathname === '/pic' && req.method === 'POST') {
      const uid = req.headers.get('x-player-id') || '';
      const s = this.load();
      if (!s) return json({ error: 'Room not open.' }, 404);
      if (!s.players.some(p => p.id === uid)) return json({ error: 'Not in this room.' }, 403);
      const body = await req.json();
      const targetId = String(body.targetId || '');
      const cardName = lim(body.cardName, 40);
      const data = typeof body.data === 'string' ? body.data : '';
      if (body.round !== s.round || !['play', 'done'].includes(s.phase)) return json({ ok: false });
      if (!s.cards?.[targetId] || s.cards[targetId].n !== cardName) return json({ ok: false });
      if (!sees(s, uid, targetId)) return json({ error: 'Cannot view this card.' }, 403);
      if (!PIC_RE.test(data) || data.length >= MAX_PIC_LEN) return json({ error: 'Picture invalid or too large.' }, 400);
      const k = targetId + '|' + cardName;
      this.sql.exec(
        'INSERT INTO pics (k, round, target_id, data) VALUES (?, ?, ?, ?) ON CONFLICT(k) DO UPDATE SET data = excluded.data',
        k,
        s.round,
        targetId,
        data
      );
      for (const ws of this.ctx.getWebSockets()) {
        const sockUid = ws.deserializeAttachment()?.uid;
        if (!sockUid || !sees(s, sockUid, targetId)) continue;
        try {
          ws.send(JSON.stringify({ type: 'pic', key: k, data }));
        } catch {}
      }
      return json({ ok: true });
    }

    if (pathname === '/ws') {
      if ((req.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      const uid = req.headers.get('x-player-id') || '';
      let rawName = 'Player';
      try { rawName = decodeURIComponent(req.headers.get('x-player-name') || 'Player'); } catch {}
      const name = lim(rawName, 16) || 'Player';
      const s = this.load();
      if (!s) return json({ error: 'That room isn\'t open. Check the code.' }, 404);

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ uid, name });

      // Auto-seat player if they aren't already in the room (so ?room= links work in one click).
      if (!s.players.some(p => p.id === uid)) {
        const prev = freshen(structuredClone(s));
        const r = acts.join(prev, uid, { name });
        if (typeof r === 'string') {
          try {
            server.send(JSON.stringify({ type: 'error', msg: r }));
            server.close(1008, 'room full');
          } catch {}
          return new Response(null, { status: 101, webSocket: client });
        }
        prev.rev = (prev.rev || 0) + 1;
        prev.ev = { ...(prev.ev || {}), n: (s.ev?.n || 0) + 1 };
        prev.t = Date.now();
        this.save(prev);
        this.broadcast(prev);
        await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
        await this.syncHubRoom(prev);
      } else {
        try {
          server.send(JSON.stringify({ type: 'state', room: roomView(s, uid), pics: this.picsFor(s, uid) }));
        } catch {}
      }
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response('Not found', { status: 404 });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== 'string' || message.length > MAX_WS_BYTES) return;
    const att = ws.deserializeAttachment();
    const uid = att?.uid;
    if (!uid) return;
    let msg;
    try { msg = JSON.parse(message); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;
    const actionName = msg.t === 'never' ? 'swap' : msg.t;
    if (!Object.hasOwn(acts, actionName)) return;
    const actionFn = acts[actionName];

    let dealCtx = null;
    if (DEAL_ACTS.has(msg.t)) {
      const ctxRes = await hubStub(this.env).fetch('https://hub/deal-context');
      if (ctxRes.ok) dealCtx = await ctxRes.json();
    }

    // Re-load authoritative state AFTER any outbound await so concurrent updates are never overwritten.
    const current = this.load();
    if (!current) {
      try { ws.send(JSON.stringify({ type: 'closed', msg: 'That room has closed.' })); } catch {}
      return;
    }

    const n = freshen(structuredClone(current));
    const oldRound = current.round;
    const oldPhase = current.phase;
    const before = tally(n);
    const oldEv = n.ev;
    const oldEvN = n.ev?.n || 0;

    if (dealCtx) {
      setOurs(Array.isArray(dealCtx.ours) ? dealCtx.ours : []);
      msg = { ...msg, skips: dealCtx.skips || {} };
    }

    const res = actionFn(n, uid, msg);
    if (res === false) return;
    if (typeof res === 'string') {
      try { ws.send(JSON.stringify({ type: 'toast', msg: res })); } catch {}
      return;
    }

    if (n.gone) {
      await this.destroyRoom(current.code, 'That room has closed.');
      return;
    }

    const banked = n.bank;
    delete n.bank;
    if (n.ev !== oldEv) n.ev = { ...n.ev, n: oldEvN + 1 };
    n.rev = (n.rev || 0) + 1;
    n.t = Date.now();
    this.save(n);

    if (n.round !== oldRound || n.phase === 'lobby' || n.phase === 'vote' || (oldPhase === 'play' && n.phase === 'pick')) {
      this.sql.exec('DELETE FROM pics');
    } else if ((msg.t === 'swap' || msg.t === 'never') && msg.id) {
      this.sql.exec('DELETE FROM pics WHERE target_id = ?', String(msg.id));
    }

    // Broadcast immediately after save before outbound Hub calls so revisions stay ordered on the wire.
    this.broadcast(n);
    await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);

    const moved = n.round !== oldRound || n.phase === 'lobby' || (msg.t === 'drop' && oldPhase === 'done');
    const deltas = moved ? {} : scoreDelta(before, tally(n));
    if (banked) {
      for (const [id, d] of Object.entries(scoreDelta({}, banked))) {
        const prev = deltas[id] || { name: d.name, pts: 0, wins: 0, rounds: 0 };
        deltas[id] = { name: d.name, pts: prev.pts + d.pts, wins: prev.wins + d.wins, rounds: prev.rounds + d.rounds };
      }
    }
    const hub = hubStub(this.env);
    if (Object.keys(deltas).length) {
      await hub.fetch('https://hub/score', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deltas })
      }).catch(() => {});
    }
    if (msg.t === 'never' && msg.id && msg.n) {
      await hub.fetch('https://hub/skip', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: msg.id, cardName: msg.n })
      }).catch(() => {});
    }
    if (msg.t === 'rename' && (msg.id || uid) === uid) {
      const p = n.players.find(x => x.id === uid);
      if (p) {
        await hub.fetch('https://hub/rename', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: uid, name: p.name })
        }).catch(() => {});
      }
    }

    await this.syncHubRoom(n);
  }

  webSocketClose() {}
  webSocketError() {}
}
