# Implementation plan

- **Mode:** Preparation-only (no product implementation authorized yet).
- **Repository:** `https://github.com/MayberryDT/guess-your-character` (public, branch `main`).
- **Companion owners:** [SPEC.md](SPEC.md) (behavior & protected choices) · [COPYWRITING.md](../COPYWRITING.md) (audience & voice) · [juice.md](../juice.md) (creative direction) · [AGENTS.md](../AGENTS.md) (entrypoints & commands).

## Outcome

Baseline game is unpacked, polished for standalone play, iconized, and published at commit `89b6734`. Seven polish outcomes are locked in below as candidate work awaiting Tyler's scope decisions before implementation begins.

Completion for the preparation phase: plan, spec, messaging brief, `juice.md`, and entrypoints exist, link cleanly, and reflect actual repository state without altering game behavior.

## Execution boundary

- **Authorized now:** Documentation and preparation only. Do **not** implement any of the seven locked-in polish items until Tyler confirms scope and gives go-ahead.
- **Preserved limits:** Keep zero-build static vanilla JS/HTML/CSS unless approved otherwise; keep `self.claude.use('db')`/`user` optional compatibility working if feasible; no external backend deployments, paid services, or new accounts without explicit approval; Chromium/Playwright must run with a currently patched browser and sandbox enabled.
- **Project icon:** `assets/icon.svg` is wired into T3 Code (`faviconPath`), `index.html`, `one.html`, and `README.md`.

## Current work

- **Candidate:** `main` at `89b6734` (plus these preparation docs).
- **Position:** Preparation-ready; product implementation paused pending scope review.
- **Next concrete action:** Resolve the open decisions below with Tyler so we can promote chosen items into an authorized implementation pass.

## Remaining outcomes (locked in, not started)

1. **Single source of truth for `one.html`:** Eliminate manual duplication of CSS, jester SVG, audio, image storage, and the 1,502-card deck between `one.html` and `style.css`/`app.js`/`deck.js` (zero-dep generator script for `file://` support, or drop duplicate and use offline caching).
2. **Unlock `AudioContext` on first user gesture:** Defer opening sound effects until first pointer/key interaction so both pages load with zero `AudioContext` autoplay console warnings and the opening slap plays reliably.
3. **Real multi-device sync outside Claude:** Optionally wire a backend (e.g., Supabase Realtime, PartyKit, or WebRTC/PeerJS with room codes) behind the existing `engine.js` action model so separate phones can join from GitHub Pages.
4. **Fix minor `engine.js` & `app.js` rough edges:** Avoid pushing a discarded round into `s.last` during `recat`; guard `setTimeout(snd.slap, ...)` when its element is unmounted; pass attributes into `head()` instead of `.replace()` string surgery in `dress()`.
5. **`one.html` feature parity with `app.js`:** Add category voting (`vote`), the 16 franchise `SETS`, custom "Our own cards", skip lists ("They don't know it"), and "What everyone knows" source toggles where appropriate for one-screen play.
6. **Surface the `IDEAS` starter question list:** Expose the 30 built-in yes/no questions from `deck.js` in the UI (e.g., inside Notes or the lobby).
7. **Self-host fonts & enable GitHub Pages:** Bundle `Lilita One` and `Nunito Sans` `.woff2` files locally for offline visual parity, and turn on GitHub Pages on `main` (root; `.nojekyll` is already present).

## Decisions needed before implementation

- **Scope:** Which of items 1–7 are in the next build pass vs deferred/dropped?
- **`one.html` architecture (item 1):** Keep `file://` standalone support via a tiny zero-dep build script, or move to ES-module app + PWA/service worker?
- **Multiplayer backend (item 3):** Stay one-screen/host-only for now, or add a backend (and if so: PeerJS/WebRTC serverless, Supabase Realtime, or PartyKit)?
- **Feature parity (item 5):** Which `app.js` features make sense on one shared screen (e.g., franchise `SETS`, source toggles, custom cards, voting)?
- **Font hosting & GitHub Pages (item 7):** Self-host `.woff2` files and enable GitHub Pages on `MayberryDT/guess-your-character`?
- **Playable E2E coverage:** Add a small repeatable browser E2E check script (sandboxed Chromium) covering core flows alongside the next code pass?

## Evidence (baseline at `89b6734`)

- **Static & deck parity:** `node --check` passed on `deck.js`, `engine.js`, `app.js`; `vm.Script` parsed `one.html`; exact parity verified (`1,502` cards, `36` traits, `130` `EMO` entries, `16` `art/*.jpg` portraits with no EXIF metadata, `assets/icon.svg` + `assets/apple-touch-icon.png` present).
- **Engine smoke check:** Verified `join` → `start` → `vote` → `choose` → `pick` → `claim` → `judge` → `done` → `undo` on `engine.js`.
- **Visual render check:** Sandboxed Chromium `159.0.8154.112` screenshots inspected for `index.html` and `one.html` at `1280x820` and `390x844`; zero runtime errors, only the expected `AudioContext` autoplay notice before first gesture.
- **Limits:** Interactive multi-step UI click-through E2E, IndexedDB bulk picture upload, live `self.claude.use('db')` rooms, and Web Audio playback by ear are not yet verified.
