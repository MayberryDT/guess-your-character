# Audience, meaning, and voice

Non-commercial brief for **Guess your character** (no paid offer, funnel, or market-research template). Related owners: [SPEC.md](docs/SPEC.md) · [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) · [juice.md](juice.md).

## Who encounters this and where

- **Confirmed product context:** Friends (2–8 players) playing a live guessing game either around one shared screen/phone or over a voice call, plus anyone landing on the GitHub repository or a future GitHub Pages link.
- **Inferred arrival state:** People are ready to laugh and start quickly with zero patience for setup manuals, accounts, or clutter. On phones, players hold the screen close to their chest or pass it quickly between hands.

## What the work communicates

- **Immediate promise:** One tap starts a playful, animated game-show round where everyone sees every character except their own.
- **Desired response:** Curiosity, quick teasing banter, anticipation before revealing a card, and effortless replay ("next round!").
- **Purposeful openness:** The game provides cards, themes, and optional picture hooks — the comedy and social rhythm belong to the players talking out loud.

## Voice and expressive boundaries

- **Tone (observed in existing game copy):** Plain, warm, brisk, lightly mischievous game-show host. Short imperative buttons (`Curtain up`, `Deal or pick`, `With a host`, `Back to title`, `I guessed mine!`). Sentence case, everyday words, zero technical jargon.
- **Show don't lecture:** Peek warnings and rules are scannable one-liners (`No peeking.`, `Ask one yes or no question or make one guess. Not both.`).
- **Boundaries:**
  - Never expose hidden characters in status text, labels, or aria text.
  - Never drop standalone players onto a dead-end login or "coming soon" wall; describe what actually works right now.
  - Keep dock copy tight enough for `390px` phones without overflowing or burying the main action.
  - Keep attributions accurate and modest (public-domain Wikimedia credit lines on built-in portraits).

## Basis and limits

- Derived directly from existing repository copy (`index.html`, `app.js`, `one.html`, `README.md`), commit `89b6734`, and Tyler's request to polish and publish the game with a matching favicon. No external audience study was requested or run.
