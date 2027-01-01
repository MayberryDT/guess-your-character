# AGENTS.md

## Project entrypoints

- **Current plan, authority, and next action:** [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
- **Product contract and protected design:** [docs/SPEC.md](docs/SPEC.md)
- **Audience, meaning, and voice:** [COPYWRITING.md](COPYWRITING.md)
- **Creative direction:** [juice.md](juice.md)

Start with [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) before changing code or adding features. Do not start implementing until Tyler authorizes kicking off the implementation plan.

## Creative work

For creative, visual, motion, audio, or copy work, read [juice.md](juice.md) and only the linked directions relevant to the task. Use `make-it-juicy` to apply them within scope; update useful discoveries, affected state, and stale guidance as part of that work. Routine unrelated maintenance need not load the creative record.

## Local run and checks (current baseline at `2ae9c6c`)

No build step or package install is required for the current static baseline. Once the Cloudflare migration lands, update this section with `wrangler dev` and E2E commands.

- **Serve locally (`index.html` uses ES modules):** `python3 -m http.server 8000 --bind 127.0.0.1`
- **Direct offline mode (until `one.html` is merged):** open `one.html` in a browser.
- **Static syntax checks:** `node --check deck.js && node --check engine.js && node --check app.js`
- **Cloudflare CLI (already installed & authenticated on this host):** `npx --no-install wrangler`
- **Browser verification:** use currently patched system Chromium with its sandbox enabled (never disable the sandbox or use unverified bundled browsers). Check both desktop (`1280x820`) and mobile (`390x844`) viewports when changing UI.

## Key constraints

- **Stack:** Zero-bundler vanilla HTML/CSS/JS frontend + one plain-JS Cloudflare Worker with SQLite-backed Durable Objects (Free plan).
- **Target deployment:** `https://guesswho.tylermayberry.dev` (Cloudflare Workers Static Assets + custom domain). Deployment is pre-authorized *after* local E2E checks pass during an authorized implementation run.
- **Secrets & public repo:** `https://github.com/MayberryDT/guess-your-character` stays **public** on `main`. Never commit `GROUP_INVITE_TOKEN`, device tokens, private friend-group cards, or `.dev.vars`.
- **Voice calls:** Players use Discord; do not build voice chat into the game.
- **Favicon & art:** Keep `assets/icon.svg` aligned with the game (used by T3 Code via `faviconPath`). Keep public-domain Wikimedia attributions in `ART` for all bundled portraits in `art/`.
- **Testing:** Verify observable behavior via E2E/browser flows; list failure cases before writing code if isolation is needed. Never add unit tests after implementation or tautological tests.
