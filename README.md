<img src="assets/icon.svg" width="72" height="72" alt="Guess your character">

# Guess your character

A party game for two to eight players staged as an animated jester show, with stage curtains, synthesized Web Audio sound effects, and confetti. Everyone sees every character except their own, asks yes-or-no questions out loud, and tries to guess who they are — like Hedbanz, Guess Who, or Who Am I.

## Play locally

There is no build step or dependency install.

- **One-screen / host mode (zero setup):** open [one.html](one.html) directly in a browser, or run a local server and open [index.html](index.html).
- **Full stage entry (`index.html`):** uses ES modules, so serve the folder over HTTP:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

### Game modes

- **Pass and play (one screen):** 2–8 players pass a device to see each other's cards or pick characters for each other, then take turns asking out loud.
- **With a host:** one player picks a shared theme, assigns characters (and optional images), and runs the round.
- **Live multi-device rooms (in transition):** The current `89b6734` baseline still contains legacy `self.claude.use('db')` / `user` hooks, which are being replaced by a single zero-bundler Cloudflare Workers Free plan app (SQLite Durable Objects + WebSocket Hibernation) at `https://guesswho.tylermayberry.dev` with secret group invite links and direct room join links. See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).

## Deck and artwork

- **1,502 built-in cards** across 17 categories (League of Legends, anime and manga, movies, TV and cartoons, Nintendo games, comics, mascots and legends, action/adventure games, RPGs, fighting games, shooters, indie/horror games, food and drink, around the house, animals, famous people from history, and places/landmarks), plus a slot for custom cards.
- **36 shared-trait filters** (`T` / `TAGS`), **16 franchise sets** (`SETS`), and **130 emoji portraits** (`EMO`).
- **16 bundled public-domain portraits** in `art/` (via Wikimedia Commons): Captain Hook, Cinderella, Dracula, Frankenstein's Monster, Humpty Dumpty, King Arthur, Medusa, Merlin, Peter Pan, Pinocchio, Robin Hood, Santa Claus, Sun Wukong, The Cheshire Cat, The Mad Hatter, and Zeus. Artist attributions are listed in `ART` inside `app.js` and `one.html`.
- **Custom pictures:** paste, drop, choose one file, or bulk-import a folder named after characters (e.g. `Jinx.png`, `Goku.jpg`). Images stay in your browser's IndexedDB.

## Project layout

- `index.html`, `style.css`, `app.js` — main stage UI, sound/animation engine, IndexedDB picture store, and optional live-room client.
- `engine.js` — pure room state rules (dealing, voting, five-card offers, judging, undo, scoring).
- `deck.js` — character deck, trait tags, franchise sets, emoji map, and fuzzy filename matching.
- `one.html` — self-contained single-file pass-and-play and host game (works offline and over `file://`).
- `art/` — bundled public-domain character portraits.
- `assets/icon.svg`, `assets/apple-touch-icon.png` — jester-hat-and-card app icon and favicon.

## Project docs

- [AGENTS.md](AGENTS.md) — project entrypoints, commands, and working rules.
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — current authority, locked-in polish items, and open decisions.
- [docs/SPEC.md](docs/SPEC.md) — game journeys, failure/recovery behavior, and protected design constraints.
- [COPYWRITING.md](COPYWRITING.md) — audience, meaning, and voice brief.
- [juice.md](juice.md) — creative compass and scoped expressive directions.
