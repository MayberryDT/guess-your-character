# Implementation plan

- **Mode:** Preparation-only (grill complete; implementation awaits Tyler's go-ahead).
- **Repository:** `https://github.com/MayberryDT/guess-your-character` (public, branch `main`).
- **Target URL:** `https://guesswho.tylermayberry.dev` (Cloudflare Workers Free plan).
- **Companion owners:** [SPEC.md](SPEC.md) (behavior, architecture & exclusions) · [COPYWRITING.md](../COPYWRITING.md) (audience & voice) · [juice.md](../juice.md) (creative direction) · [AGENTS.md](../AGENTS.md) (entrypoints & commands).

## Outcome

Ship a single unified, zero-bundler **Guess your character** web app on Cloudflare Workers Free plan (`guesswho.tylermayberry.dev`) for Tyler's friend group (Discord voice calls + in-person nights): real-time multi-device rooms via SQLite Durable Objects & WebSocket Hibernation, device-token identity with persistent scoreboard/skips/custom cards, secret group invite links + direct room join links, unified one-screen/host play (duplicate `one.html` and Claude runtime code removed), expanded 1,502+ character deck, and easy performance/rough-edge wins.

## Execution boundary

- **Authorized now:** Documentation/preparation only — do **not** start product code until Tyler gives the go-ahead.
- **Authorized once Tyler starts implementation:** Build, verify locally with `wrangler dev` + sandboxed Chromium E2E, run independent code review, and **deploy straight to `guesswho.tylermayberry.dev`** once local E2E passes.
- **Hard limits:** Cloudflare Free plan only (no paid services); zero bundler / plain JS Worker + vanilla frontend; no in-app voice chat; keep GitHub repo public with zero secrets or private group cards committed; Chromium/Playwright sandbox always enabled; no polish rabbit hole beyond easy wins.
- **Host facts verified (read-only):** `npx --no-install wrangler` is `4.177.0`, signed in (`mayberrydt@gmail.com`) with `workers`, `workers_routes`, `d1`, and `zone` permissions; `tylermayberry.dev` is proxied through Cloudflare.

## Current work

- **Candidate:** `main` at `2ae9c6c` (prep docs being rewritten from the completed 3-round grill).
- **Position:** All product, hosting, identity, deck, and scope decisions are settled. Preparation-ready.
- **Next concrete action:** Wait for Tyler's go-ahead to begin Outcome 1 (plus any must-have franchise names he wants added to Outcome 4).

## Remaining outcomes (ordered, not started)

1. **Unified Cloudflare layout & runtime cleanup:** Configure `wrangler.jsonc` (Workers Static Assets + `new_sqlite_classes: ["GroupHub", "GameRoom"]` + custom domain `guesswho.tylermayberry.dev`); remove duplicate `one.html` and all `self.claude` / `<claude-share>` / `window.claude.hot` code.
2. **Backend (`GroupHub` & `GameRoom` SQLite DOs):** Implement WebSocket Hibernation rooms sharing `engine.js` and `deck.js`, device-token identity (no login), `GROUP_INVITE_TOKEN` secret-gated invite links + `?room=` direct join links, server-side hidden-card filtering, persistent scoreboard/skip lists/custom cards, and per-round shared room pictures with 12h alarm cleanup.
3. **Unified frontend (`app.js`):** Replace Claude `db`/`user` calls with Worker HTTP + WebSocket sync (instant push + reconnect), add one-screen pass-and-play and host modes directly into the main app, wire `?invite=` and `?room=` handling, and keep uninvited visitors cleanly on one-screen/host play.
4. **Deck expansion:** Preserve all 1,502 existing cards (including League/anime defaults and friend-group tone) and fill popular gaps across gaming, modern anime, TV/movies, and pop culture with clean trait tags and verified zero-duplicate/zero-unmatched integrity.
5. **Easy perf, bug fixes & locked-in juice:** Unlock `AudioContext` on first gesture; fix `recat`/`s.last` and unmounted `slap()` timeout; pass attributes into `head()` instead of `dress()` string replace; cut unnecessary full-DOM redraws/polling; cache static assets. Implement accepted `juice.md` upgrades: claim spotlight + all-jesters-stare + X-eyes/happy-eyes + tiny crown; winner-`HAT`-color confetti burst from jester origin; deterministic resting card tilts (`-2.5°..+2.5°`), `3px` slap bump/dust, flick-on-swap, 5-card fan/launch; honk nose flash + bell whip + optional mobile haptics.
6. **Earshot sound overhaul:** Run `Leonxlnx/earshot` locally at authoring time (isolated venv, never a runtime/Cloudflare dependency) from a custom `sounds.json` spec to render one loudness-normalized audio sprite (`public/sfx/sprite.webm`, `public/sfx/sprite.mp3`, `public/sfx/sprite.json`) covering taps, curtain sweeps, card slaps/flicks/flips, claim suspense roll, place-aware win chimes/fanfare, wrong-guess thud, and joins. Keep a compact Web Audio fallback only for novelty sounds `earshot` lacks (e.g., clown honk / sad trombone) and play with subtle ±6% pitch jitter.
7. **Repeatable E2E verification & code review:** Enumerate failure cases first, run `wrangler dev` + sandboxed Chromium E2E across two browser contexts (invite/auth check, live room WS sync, hidden-card secrecy, reconnect, picture share, sprite loading/mute/gesture unlock, one-screen/host flow, `1280×820` & `390×844` screenshots, zero load errors), and review diff/evidence.
8. **Deploy & verify live:** Set `GROUP_INVITE_TOKEN` via `wrangler secret put` (never committed), deploy to `guesswho.tylermayberry.dev`, verify live HTTPS/WS/static assets, update `README.md` + `AGENTS.md`, and hand Tyler his private invite URL.

## Blockers

None. All product decisions are settled; `GROUP_INVITE_TOKEN` is generated at deploy time.

## Evidence (baseline at `89b6734`)

- Static checks (`node --check`), `vm.Script` parse on `one.html`, deck parity (`1,502` cards, `36` traits, `130` `EMO`, `16` EXIF-free `art/*.jpg` portraits), `engine.js` smoke flow, and sandboxed Chromium `159.0.8154.112` screenshots at `1280×820` & `390×844` passed with zero runtime errors (only the expected `AudioContext` autoplay notice on load).
- **Not yet tested:** Cloudflare Worker/DO runtime, live two-device WebSocket sync, invite/secret enforcement, IndexedDB bulk picture upload, and interactive multi-step browser E2E.
