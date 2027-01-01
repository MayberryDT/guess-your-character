# AGENTS.md

## Project entrypoints

- **Current plan, authority, and next action:** [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
- **Product contract and protected design:** [docs/SPEC.md](docs/SPEC.md)
- **Audience, meaning, and voice:** [COPYWRITING.md](COPYWRITING.md)
- **Creative direction:** [juice.md](juice.md)

Start with [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) before changing code or adding features. Do not start implementing locked-in future items without explicit authorization recorded in the plan.

## Creative work

For creative, visual, motion, audio, or copy work, read [juice.md](juice.md) and only the linked directions relevant to the task. Use `make-it-juicy` to apply them within scope; update useful discoveries, affected state, and stale guidance as part of that work. Routine unrelated maintenance need not load the creative record.

## Local run and checks

No build step or package install is required.

- **Serve locally (`index.html` uses ES modules):** `python3 -m http.server 8000 --bind 127.0.0.1`
- **Direct offline mode:** open `one.html` in a browser.
- **Static syntax checks:** `node --check deck.js && node --check engine.js && node --check app.js`
- **Browser verification:** use currently patched system Chromium with its sandbox enabled (never disable the sandbox or use unverified bundled browsers). Check both desktop (`1280x820`) and mobile (`390x844`) viewports when changing UI.

## Key constraints

- Zero-build static vanilla HTML/CSS/JS unless Tyler approves introducing a build script.
- Keep `assets/icon.svg` aligned with the game; T3 Code uses it via `faviconPath`.
- Keep public-domain art attributions in `ART` inside `app.js` and `one.html` whenever changing bundled portraits in `art/`.
- Follow Tyler's testing preference: verify observable behavior via E2E/browser flows; if isolation is needed, list failure cases before writing code. Never add unit tests after implementation or tautological tests.
- Remote repo: `https://github.com/MayberryDT/guess-your-character` (public, `main`). External deployments, paid services, or new backends require explicit approval.
