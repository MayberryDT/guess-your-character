# Specification: Guess your character

Linked plan & current authority: [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). Audience & tone: [COPYWRITING.md](../COPYWRITING.md). Expressive direction: [juice.md](../juice.md).

## Problem and desired outcomes

A lightweight, joyful party game for 2–8 friends (like Hedbanz / Guess Who / Who Am I) staged as an animated jester show. Players can open it straight from GitHub Pages or locally with zero install, play on one shared screen or with a host, customize pictures in the browser, and optionally sync live rooms when hosted on a supported realtime runtime.

## User journeys

1. **Standalone landing (`index.html` without `self.claude.use('db')`):** Opens directly on the waving title, animated jester, and `Play on one screen` primary button, with `How to play`, `Add pictures`, and sound toggle below. No dead-end login wall.
2. **Pass-and-play (`one.html`):** 2–8 players configure names, deal-from-deck or pick-for-each-other mode, world filters, shared theme, and deep cuts; pass the device with peek-protection curtains; ask yes/no questions out loud; track score/undo; and return cleanly via `Back to title` (closes iframe when embedded, navigates to `index.html` when opened directly).
3. **Host mode (`one.html` / `app.js`):** One host chooses a shared category, assigns custom or suggested characters and pictures, and shares or runs the round.
4. **Live multi-device rooms (`app.js` + `engine.js`, optional runtime):** When `self.claude.use('db')` and `user` are provided, players sign in with a name, create/join 5-character rooms, vote on categories, pick 1-of-5 cards for a friend, swap/mark "They don't know it", claim/judge guesses, share compressed room pictures, maintain custom cards, and track an all-time scoreboard.
5. **Picture customization:** Players add single portraits via file picker, clipboard paste, or drag-and-drop, or bulk-import a folder matched by normalized character name (`deck.js` `match()`). Pictures stay locally in IndexedDB (`guesschar` / `pics`).

## Failure and recovery behavior

- Missing or denied `self.claude.use('db')` cleanly drops into standalone one-screen play (cancelling the 7s `slow` timer).
- Corrupted/unreadable image files display an inline status message instead of throwing.
- Denied IndexedDB persistence falls back to in-memory display for the current session with an honest warning.
- Invalid room codes, empty character inputs, or full rooms (max 8) shake the dock and show inline guidance.
- `prefers-reduced-motion: reduce` disables transitions, curtain delays, confetti, and animated loops cleanly.

## Fixed decisions and protected design

- **Visual identity:** Gold sunburst (`#ffc928` / `#ffd654`), wooden stage floor (`#b5552d` / `#7b3219`), red velvet curtains (`#d92b3f` / `#8f1529`), deep plum ink (`#2b1033`), teal accents (`#00757a` / `#159a9c`), cream character cards (`#fffaf0`), `Lilita One` display / `Nunito Sans` body typography, and animated 3-point jester mascot.
- **Icon/favicon:** [assets/icon.svg](../assets/icon.svg) (vector jester hat + tilted `?` card) and [assets/apple-touch-icon.png](../assets/apple-touch-icon.png) (180×180), bound to T3 Code `faviconPath` and linked in both HTML files.
- **Deck & art:** `deck.js` is the canonical character source (1,502 cards, 36 traits, 16 franchise `SETS`, 130 `EMO` entries). Bundled portraits live in `art/` (16 public-domain Wikimedia Commons works) and retain artist attributions in `ART`.
- **Responsive bounds:** Works smoothly at desktop (`1280x820`) and narrow mobile (`390x844`) with waving title kept clear of the side curtains and `100dvh` safe-area dock spacing.

## Exclusions (not agreed)

- No user accounts, telemetry, ads, or monetization invented for standalone GitHub Pages play.
- No server/database choice is locked in yet for cross-device sync outside Claude.
- No build toolchain/bundler added without explicit approval (keep zero-dep/zero-build simplicity unless item 1 adopts a tiny generator script).
- No post-implementation unit tests or tautological tests.

## Open product decisions

Tracked in [IMPLEMENTATION_PLAN.md#decisions-needed-before-implementation](IMPLEMENTATION_PLAN.md#decisions-needed-before-implementation) covering all seven locked-in polish outcomes.

## Verification approach

- **Runnable now:** `node --check` on `deck.js`/`engine.js`/`app.js`, `vm.Script` parse + deck-parity check on `one.html`, `engine.js` state-transition smoke check, asset/attribution existence checks, and sandboxed Chromium `159` visual checks (`1280x820` and `390x844`).
- **Planned with next implementation pass (not yet built):** Repeatable E2E browser flow covering setup → peek → reveal → guess → undo → next round, `one.html` direct navigation, `AudioContext` gesture unlock (zero console warnings on load), and any new backend/sync failure modes enumerated *before* writing code.
