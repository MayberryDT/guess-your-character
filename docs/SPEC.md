# Specification: Guess your character

Linked plan & authority: [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). Audience & tone: [COPYWRITING.md](../COPYWRITING.md). Creative direction: [juice.md](../juice.md).

## Problem and desired outcomes

A fast, joyful party game for 2–8 friends staged as an animated jester show — built primarily for Tyler's friend group (talking over Discord voice calls or playing on one shared screen in person). Everything runs from one unified app on the **Cloudflare Workers Free plan** at `https://guesswho.tylermayberry.dev`, with no Claude runtime dependency, no duplicate `one.html`, zero frontend bundler, and an expanded character deck.

## Confirmed architecture (Cloudflare Free plan)

- **Hosting:** Cloudflare Workers Static Assets (`wrangler.jsonc`, custom domain `guesswho.tylermayberry.dev`, `public/` served directly at zero Worker cost).
- **Backend:** One plain-JS Worker (`src/worker.js`) + two SQLite-backed Durable Objects (within Free tier limits: 100,000 req/day, 13,000 GB-s/day, 5 GB storage, 100 classes):
  - **`GroupHub`** (single instance for the group): validates `GROUP_INVITE_TOKEN` (Worker secret, never committed), registers device-token player identities, stores all-time scoreboard, `"They don't know it"` skip lists, shared `"Our own cards"`, and active room list (last 3 hours).
  - **`GameRoom`** (one instance per 5-char room code): runs `engine.js` server-authoritatively with **WebSocket Hibernation** (`ctx.acceptWebSocket`), filters hidden cards **server-side** so players never receive their own secret character, stores per-round shared pictures, and cleans up closed/stale rooms via DO alarm after 12 hours.
- **Shared rules & deck:** Browser and Worker both import `deck.js` and `engine.js` directly — one source of truth, zero bundler, zero drift.

## User journeys

1. **Group invite link (`?invite=<token>`):** Saves invite token and device token in `localStorage`, opens player-name setup (no email/password login), then shows active group rooms, all-time scoreboard, custom cards, and `Make a room`.
2. **Direct room join link (`?room=ABCDE` or `?room=ABCDE&invite=<token>`):** Drops the friend directly into room `ABCDE` (saving the group invite if included).
3. **Live multi-device room (main event, Discord for voice):** Create/join 5-char rooms, pick mode (`Pick for each other`, `Deal from the deck`, `I'll host and pick`), vote on shared categories, pick 1-of-5 cards for a friend, swap or mark `"They don't know it"`, claim/judge guesses, share compressed room pictures, track tonight + all-time points, and reconnect seamlessly over WebSocket.
4. **Uninvited / standalone play (`guesswho.tylermayberry.dev` without invite):** Opens cleanly into one-screen pass-and-play and host modes with zero access to the friend group's scoreboard, skips, custom cards, or active room list.
5. **In-person pass-and-play & host mode (unified app):** Merged directly into the single app (duplicate `one.html` deleted), supporting 2–8 players, peek curtains, custom/suggested characters, emojis, and bundled/custom pictures. Optional lightweight offline caching only if straightforward.
6. **Custom pictures:** Add per character via picker, clipboard paste, drag-and-drop, or bulk folder import (IndexedDB local store; compressed copies shared per round in `GameRoom` and deleted on round/lobby reset).

## Failure and recovery behavior

- Missing/invalid group invite token returns HTTP `403` for group/room APIs and gracefully keeps the user on standalone one-screen/host play (never leaking group data).
- Spoofed/missing player device token cannot act as another player or mutate their name/score.
- Hidden card values are stripped server-side before WebSocket broadcast (`sees(room, viewerId, targetId)`).
- Dropped WebSocket reconnects automatically with backoff and pulls fresh state snapshot without losing room progress.
- Unreadable images or denied IndexedDB fall back cleanly with inline status messages; invalid room codes/full rooms (max 8) shake the dock with plain feedback.
- `prefers-reduced-motion: reduce` disables transitions, curtain delays, confetti, and loops.

## Fixed decisions and protected design

- **Visual direction (settled):** Keep the jester-show style — gold sunburst (`#ffc928` / `#ffd654`), wooden floor (`#b5552d` / `#7b3219`), red velvet curtains (`#d92b3f` / `#8f1529`), plum ink (`#2b1033`), teal accents (`#00757a` / `#159a9c`), cream forehead cards (`#fffaf0`), `Lilita One` / `Nunito Sans`, animated jester mascot, and the accepted reactive juice upgrades listed in [juice.md](../juice.md).
- **Audio (`earshot` sprite):** Commit one loudness-normalized audio sprite built offline with `Leonxlnx/earshot` (`public/sfx/sprite.webm` + `sprite.mp3` fallback + `sprite.json`), decoded once via Web Audio API with gesture unlock, mute toggle, and ±6% pitch jitter. Keep Python/`earshot` strictly out of the deployed app and runtime; retain compact Web Audio synthesis fallback only for novelty sounds `earshot` lacks (e.g., clown honk / sad trombone).
- **Icon/favicon:** [public/assets/icon.svg](../public/assets/icon.svg) and [public/assets/apple-touch-icon.png](../public/assets/apple-touch-icon.png) wired to T3 Code `faviconPath` and HTML head.
- **Deck & art:** Keep all 1,502 original cards (including League/anime defaults & friend-group flavor) and expand across gaming, modern anime, TV/movies, and pop culture. **Every card carries a real picture of its subject** (settled 2025): cards must show the named character or thing, never a mismatched subject, and each bundled picture keeps a credit line linking to the page it came from. A wrong picture counts as a defect; a plain emoji is better than a wrong face.
- **Public repo hygiene:** `MayberryDT/guess-your-character` stays **public**; no secrets, real invite tokens, or private friend-group custom cards committed.
- **Performance & easy wins only:** Unlock `AudioContext` on first gesture, fix `recat`/`s.last` and unmounted `slap()` timeout, remove `dress()` string replace, avoid redundant full-DOM redraws/polling, and cache static assets cleanly.

## Exclusions (explicitly out of scope)

- **No in-app voice chat** (friends use Discord).
- **No email/password/OAuth login** and **no Claude runtime code** (`self.claude`, `<claude-share>`, `window.claude.hot` removed).
- **No separate `one.html`** or `file://` build target.
- **No frontend framework, TypeScript, or bundler** (plain JS Worker + vanilla JS/CSS/HTML).
- **No paid Cloudflare features** or third-party backend services.
- **No extended polish rabbit hole** (e.g. extra soundboards, timers, or redesign prototypes).
- **No unit tests written after code** or tautological tests.

## Verification approach

- **Failure cases to enumerate before coding Worker/DO:** invalid/missing invite token, forged device token, hidden-card leak over WS payload, stale/duplicate room action race, WS disconnect/reconnect mid-round, round-reset pic cleanup, empty/over-limit picture payload, and `recat` with zero guesses.
- **Runnable checks:** `node --check` on frontend + Worker modules; deck integrity check (0 duplicates, 0 unmatched tags/EMO); local `wrangler dev` + sandboxed Chromium E2E across two separate browser contexts verifying live room creation, invite link, WS sync, hidden-card secrecy in network payloads, claim/judge/score/undo, custom card persistence, and unified one-screen pass-and-play at `1280×820` & `390×844` with zero console warnings/errors; live post-deploy HTTPS/WS check on `guesswho.tylermayberry.dev`.
