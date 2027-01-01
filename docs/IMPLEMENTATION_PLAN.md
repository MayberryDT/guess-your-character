# Implementation plan

- **Mode:** Complete (live deployed; awaiting Tyler's hands-on acceptance / playtest feedback).
- **Repository:** `https://github.com/MayberryDT/guess-your-character` (public, branch `main`).
- **Live URL:** `https://guesswho.tylermayberry.dev` (Cloudflare Workers Free plan, Version ID `6b9c0eae-1ebc-4004-879d-4b03c7dcb160`).
- **Companion owners:** [SPEC.md](SPEC.md) · [COPYWRITING.md](../COPYWRITING.md) · [juice.md](../juice.md) · [AGENTS.md](../AGENTS.md).

## Outcome

All 8 agreed outcomes are implemented, verified locally, independently reviewed with findings fixed, and deployed live to `https://guesswho.tylermayberry.dev`:

1. Unified zero-bundler Cloudflare Workers layout (`wrangler.jsonc`, `public/`, `src/worker.js`, `public/_headers`); duplicate `one.html` and all Claude runtime code removed.
2. `GroupHub` & `GameRoom` SQLite Durable Objects with WebSocket Hibernation, device-token identity, `GROUP_INVITE_TOKEN` secret-gated invite links, `?room=` direct joins, server-side hidden-card/picture filtering, per-round pic storage, and 12h alarm cleanup.
3. Unified `public/app.js` + `public/one.js` + `public/shared.js` sharing `public/deck.js` and `public/engine.js` with the Worker.
4. Deck expanded cleanly from 1,502 → **1,640 unique cards** (0 duplicates, 0 unmatched `TAGS`, 0 invalid traits).
5. Perf, bug fixes, and accepted `juice.md` upgrades implemented: gesture-unlocked audio & haptics, zero-warning load console, `recat`/`s.last` fix, unmounted `slap()` guard, parameterized `head()`, targeted `patchPic()` updates, claim spotlight + all-jesters-stare pupils, happy/dizzy faces + crown, winner-`HAT`-color origin confetti, deterministic resting card tilts, `3px` slap bump + dust puff, flick-on-swap, 5-card fan/launch, honk bell whip + nose flash.
6. `Leonxlnx/earshot` audio sprite built offline into `public/sfx/sprite.{webm,mp3,json}` (16 clean cues, `141 KB` WebM/Opus, `271 KB` MP3 fallback) with decode fallback and ±6% pitch jitter.
7. Local `wrangler dev` E2E + security + regression checks, sandboxed Chromium `159` visual checks (`1280×820` & `390×844`, zero console output), and independent code review (all High/Medium + key Low findings fixed).
8. Deployed to `https://guesswho.tylermayberry.dev` with `GROUP_INVITE_TOKEN` stored strictly as a Worker secret (never committed).
9. **Card pictures for all 1,640 cards.** `tools/art/resolve.mjs` resolves every card to a source picture (Riot Data Dragon champion art, PokeAPI official artwork, Wikipedia / Wikimedia Commons, or the franchise's own wiki), `tools/art/build.mjs` downloads and converts to `public/art/*.webp` (420 px max side, ~19 KB average, 35 MB total) plus `public/art/manifest.js` credits, and `public/shared.js` `pic()` / `artCredit()` serve them with a `Picture: <source>` link in the card info sheet. Resolution, conversion, and a card's rendered picture are verified; Tyler reviewed the full grid in `tools/art/grid.mjs` and accepted the set. Obscure or ambiguous cards still resolve through the franchise wiki fallback chain, and any wrong picture is a defect to fix in `tools/art/fixed.json`.

## Evidence

- **Syntax & deck:** `node --check` passed on `src/worker.js`, `public/app.js`, `public/one.js`, `public/shared.js`, `public/deck.js`, `public/engine.js`; `public/deck.js` verified at `1,640` cards, `18` worlds, `0` duplicates, `0` bad tags/traits.
- **Audio sprite:** `earshot` audited all 16 cues as `clean` (`sprite.webm` `141 KB`, `sprite.mp3` `271 KB`, `sprite.json` `609 B`).
- **Local `wrangler dev` E2E + security:** Full 2-client WebSocket flow (`rev=1` → `rev=17` → `closed`), `403`/`401`/`400`/`404`/`409` auth & validation checks, HTTP query-invite rejection, non-Latin1 emoji player name WS join, blind 1-of-5 offers, server-side hidden-card & picture secrecy, non-member `/api/rooms/:code` blocking, leader self-swap oracle block + `n: null` self-swap, `never` skip, `recat` clean `s.last`, `claim`/`wrong`/`right`/`done`, all-time scoreboard persistence, `ping`/`pong` keepalive, `undo`, aborted 0-guess round returning to `lobby` with `rounds: 0`, and malformed/oversized frame resilience.
- **Visual & console:** Sandboxed Chromium `159.0.8154.112` rendered uninvited desktop (`1280×820`), uninvited mobile (`390×844`), and invited onboarding (`1280×820`) with `CONSOLE OUTPUT: []`.
- **Live HTTPS check (`guesswho.tylermayberry.dev`):** `200` on `/`, `/sfx/sprite.{json,webm,mp3}`, `/assets/icon.svg`, `/art/dracula.jpg`; `cache-control: public, max-age=0, must-revalidate` and `referrer-policy: no-referrer` on `/`; `403` without/with wrong invite token; `200` empty group state with real secret token.

## Remaining limits & next action

- **Hands-on playtest:** Real multi-human Discord game night, audible speaker listening to the 16 `earshot` cues, iOS Safari WebM/MP3 decode path, and IndexedDB bulk folder import have not yet been tested by Tyler.
- **Next action:** Share the private invite link (delivered in chat, never committed) with friends and play a round; report any tweak you want to sounds, cards, or feel.
