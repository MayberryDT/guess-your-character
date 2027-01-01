# Audience, meaning, and voice

Non-commercial brief for **Guess your character** (no paid offer, funnel, or marketing template). Related owners: [SPEC.md](docs/SPEC.md) · [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) · [juice.md](juice.md).

## Who encounters this and where

- **Primary audience (confirmed):** Tyler's friend group (2–8 players) playing live across separate devices while hanging out in **Discord voice chat**, plus occasional in-person one-screen nights. League of Legends, anime, and video-game fluency are welcome defaults (keep friend-group flavor like `"Wizard - Siege of Champions"` and `"Trey's dog"` placeholders).
- **Secondary audience (confirmed):** Anyone who stumbles onto the public GitHub repo or `guesswho.tylermayberry.dev` without an invite link — they should land on a clean, working one-screen/host game with no broken auth wall and no exposure of private group scores or custom cards.

## What the work communicates

- **Immediate promise:** Click a link, slap your name in, and jump straight into a fast animated guessing round while talking in Discord.
- **Desired response:** Quick setup, laughs, curiosity, and zero friction hitting `Next round`.
- **Purposeful openness:** The app handles cards, hidden state, themes, scores, and pictures; all voice banter, hints, and comedic timing live in Discord or in the room.

## Voice and expressive boundaries

- **Tone (confirmed from existing game copy):** Plain, warm, brisk, lightly mischievous game-show host. Short imperative labels (`Curtain up`, `Pick for each other`, `I guessed mine!`, `Three more`, `They don't know it`). Sentence case, everyday words, zero technical jargon.
- **Boundaries:**
  - Never expose hidden characters in DOM text, aria labels, or WebSocket payloads to the player wearing them.
  - Never add fake voice-call UI, login/password walls, or dead-end runtime errors.
  - Keep dock copy compact enough for `390px` phones.
  - Keep public-domain Wikimedia portrait attributions intact and accurate.

## Basis

- Grounded directly in Tyler's 3-round preparation grill (2027-01-01), existing repository copy at `89b6734`, and `docs/SPEC.md`. No external audience study was requested or run.
