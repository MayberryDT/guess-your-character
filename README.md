<img src="public/assets/icon.svg" width="72" height="72" alt="Guess your character">

# Guess your character

A party game for two to eight friends staged as an animated jester show, with stage curtains, an [earshot](https://github.com/Leonxlnx/earshot)-generated audio sprite, reactive jester expressions, and confetti. Everyone sees every character except their own, asks yes-or-no questions out loud (over Discord or around one phone), and tries to guess who they are.

Live at [https://guesswho.tylermayberry.dev](https://guesswho.tylermayberry.dev).

## Game modes

- **Live rooms (with a group invite link):** Zero-login player name + saved device token. Supports direct room join links (`?room=ABCDE`), secret group invite links (`?invite=...`, stripped from the address bar after saving), category voting, 1-of-5 picking, swaps/`They don't know it` skips, server-side hidden-card and picture secrecy, custom cards, and an all-time scoreboard synced in real time via WebSocket Hibernation.
- **Pass and play / Host mode (one screen):** Open [https://guesswho.tylermayberry.dev](https://guesswho.tylermayberry.dev) without an invite link and tap **Play on one screen** — no account or invite needed, and zero exposure of private group data.

## Run locally

There is no build step or `package.json` dependency install. Wrangler (`wrangler`) runs the Worker, SQLite Durable Objects, and static assets locally:

```sh
printf 'GROUP_INVITE_TOKEN=local-dev-secret-change-me\n' > .dev.vars
npx --no-install wrangler dev --port 8787 --local
```

Open `http://localhost:8787` for one-screen mode, or `http://localhost:8787/?invite=local-dev-secret-change-me` for live rooms.

## Deck, art, and sound

- **1,640 built-in cards** across 17 categories (League of Legends, anime and manga, movies, TV and cartoons, Nintendo games, comics, mascots and legends, action/adventure games, RPGs, fighting games, shooters, indie/horror games, food and drink, around the house, animals, famous people from history, and places/landmarks), plus a private group slot for custom cards.
- **36 shared-trait filters**, **16 franchise sets**, and **130 emoji portraits** in [public/deck.js](public/deck.js).
- **A picture for all 1,640 cards** in `public/art/` (35 MB of WebP, ~19 KB each): Riot's official champion art for League, official Pokémon artwork, and Wikipedia / Wikimedia Commons / the matching franchise wiki for everything else. `public/art/manifest.js` maps each card to its picture and the source page shown in the card's info sheet.
- **Rebuild the art** with `node tools/art/resolve.mjs` (resolves every card to a source picture) then `node tools/art/build.mjs` (downloads, converts to WebP, writes the manifest). `tools/art/grid.mjs` builds a one-page visual grid of everything for review.
- **Custom pictures:** paste, drop, choose one file, or bulk-import a folder named after characters (e.g. `Jinx.png`, `Goku.jpg`). Stored locally in IndexedDB; compressed copies share per round and clear automatically on round/lobby reset.
- **Sound sprite:** 16 loudness-normalized SFX cues generated offline with [Leonxlnx/earshot](https://github.com/Leonxlnx/earshot) into `public/sfx/sprite.{webm,mp3,json}` (`141 KB` WebM/Opus, `271 KB` MP3 fallback), decoded via Web Audio API with first-gesture unlock and subtle pitch jitter.

## Project layout

- `wrangler.jsonc` — Cloudflare Workers Static Assets, SQLite Durable Objects (`GroupHub`, `GameRoom`), and custom domain route.
- `src/worker.js` — plain-JS Worker API, invite/device-token auth, `GroupHub` (group scoreboard/skips/custom cards/rooms), and `GameRoom` (WebSocket Hibernation room engine with server-side hidden-card filtering).
- `public/index.html`, `public/style.css`, `public/app.js`, `public/one.js`, `public/shared.js` — unified zero-bundler frontend (online rooms + one-screen/host mode + audio sprite + jester mascot).
- `public/deck.js`, `public/engine.js` — canonical deck and pure room rules shared directly by both browser and Worker.
- `public/art/`, `public/assets/`, `public/sfx/`, `public/_headers` — portraits, vector icon (`icon.svg`), audio sprite, and cache/security headers.

## Project docs

- [AGENTS.md](AGENTS.md) — project entrypoints, commands, and working rules.
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — shipped state, evidence, and remaining limits.
- [docs/SPEC.md](docs/SPEC.md) — architecture, journeys, failure behavior, and protected design constraints.
- [COPYWRITING.md](COPYWRITING.md) — audience, meaning, and voice brief.
- [juice.md](juice.md) — creative compass and scoped expressive directions.
