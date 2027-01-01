# AGENTS.md

## Project entrypoints

- **Current plan, authority, and next action:** [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
- **Product contract and protected design:** [docs/SPEC.md](docs/SPEC.md)
- **Audience, meaning, and voice:** [COPYWRITING.md](COPYWRITING.md)
- **Creative direction:** [juice.md](juice.md)

Start with [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) before changing code or adding features.

## Creative work

For creative, visual, motion, audio, or copy work, read [juice.md](juice.md) and only the linked directions relevant to the task. Use `make-it-juicy` to apply them within scope; update useful discoveries, affected state, and stale guidance as part of that work. Routine unrelated maintenance need not load the creative record.

## Local run, checks, and deploy

Zero bundler or `package.json` install is required.

- **Local dev server (Worker + Durable Objects + Static Assets):** `npx --no-install wrangler dev --port 8787 --local` (requires gitignored `.dev.vars` containing `GROUP_INVITE_TOKEN=<token>`).
- **Syntax checks:** `for f in src/worker.js public/app.js public/one.js public/shared.js public/deck.js public/engine.js; do node --check "$f"; done`
- **Deploy:** `npx --no-install wrangler deploy` (deploys to `https://guesswho.tylermayberry.dev`). Secret `GROUP_INVITE_TOKEN` is managed via `wrangler secret put GROUP_INVITE_TOKEN`.
- **Browser verification:** use currently patched system Chromium with its sandbox enabled (never disable the sandbox or use unverified bundled browsers). Check desktop (`1280x820`) and mobile (`390x844`) viewports when changing UI.

## Key constraints

- **Stack:** Zero-bundler vanilla HTML/CSS/JS frontend (`public/`) + one plain-JS Cloudflare Worker (`src/worker.js`) with SQLite-backed Durable Objects (`GroupHub`, `GameRoom` with WebSocket Hibernation) on the Free plan. `public/deck.js` and `public/engine.js` are shared by both browser and Worker.
- **Secrets & public repo:** `https://github.com/MayberryDT/guess-your-character` stays **public** on `main`. Never commit `GROUP_INVITE_TOKEN`, device tokens, private friend-group cards, `.dev.vars`, or `.wrangler/`.
- **Audio:** `public/sfx/sprite.{webm,mp3,json}` is generated offline via [earshot](https://github.com/Leonxlnx/earshot) and served as immutable static assets. Do not add Python as a runtime dependency.
- **Voice calls:** Players use Discord; do not build voice chat into the game.
- **Favicon & art:** Keep `public/assets/icon.svg` aligned with the game (used by T3 Code via `faviconPath`). Every card's picture lives in `public/art/<card-slug>.webp` with its credit in `public/art/manifest.js`; rebuild via `tools/art/resolve.mjs` then `tools/art/build.mjs`, and review with `tools/art/grid.mjs`. A picture must show that card's actual subject.
- **Testing:** Verify observable behavior via E2E/browser flows; enumerate failure cases before writing code if isolation is needed. Never add unit tests after implementation or tautological tests.
