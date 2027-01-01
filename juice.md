# Juice compass

Compact creative direction for **Guess your character**. Fixed design and architecture live in [docs/SPEC.md](docs/SPEC.md); work order and authority live in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md); audience and voice live in [COPYWRITING.md](COPYWRITING.md).

## Creative compass

*The jester-show visual direction is settled and accepted by Tyler — keep it cohesive, tighten rough edges and performance, and avoid a polish rabbit hole.*

The game should feel like a **bright, cheeky tabletop theater show** built for a friend group in Discord or around one phone: velvet curtains parting on a sunlit gold stage, cream cards slapped onto grinning jesters, chunky spring-loaded buttons, and crisp synthesized foley when someone nails a guess or whiffs.

- **Restraint during questioning:** Keep cards crisp, big, and legible while friends talk over Discord or across a table; subtle jester bobbing never fights readability.
- **Punchy reveals, zero bloat:** Curtain wipes, card slaps/flips, confetti, and stamps belong on round transitions, claims, and wins — keep them snappy and clean (fix audio timing and unmounted timeouts, don't pile on extra gimmicks).
- **One toybox across surfaces:** The jester-hat-and-`?`-card icon (`assets/icon.svg`), plum ink outlines (`#2b1033`), sunburst gold (`#ffc928`), and chunky rounded type match across the browser tab, T3 Code sidebar, README, and live stage.
- **Accessibility & secrecy:** Honor `prefers-reduced-motion: reduce` cleanly and keep hidden cards strictly hidden.

## Relevant directions

| Direction | Read / applies when | Scope | State |
| --- | --- | --- | --- |
| Jester-show stage & mascot | Layout, curtains, cards, colors | `style.css`, `app.js`, `assets/icon.svg` | Accepted (Tyler confirmed keeping style; icon visual awaiting final glance) |
| Playful card physics & reveals | Round transitions, claims, swaps, wins | `curtain`, `slap`, `flip`, `stamp`, `party`, `antics` | Accepted (fix unmounted `slap()` timeout during implementation) |
| Claim spotlight & reactive faces | `"I guessed mine!"`, `Yes`, `Nope`, win states | All-jesters-stare pupils, spotlight cone, `#rays` slow, X-eyes/droopy bells, happy squint eyes + tiny crown | Accepted (locked in; implement in Outcome 5) |
| Paper physics, tilts & origin confetti | Card slap, swap, 5-pick fan, win burst | Resting tilts (`-2.5°..+2.5°`), `3px` bump + dust puff, flick-on-swap, 5-card fan/launch, winner-`HAT`-color confetti burst | Accepted (locked in; implement in Outcome 5) |
| Honk fidget toy & mobile haptics | Idle jester tapping while muted in Discord | Nose flash, squash/stretch, bell whip, optional `navigator.vibrate` | Accepted (locked in; implement in Outcome 5) |
| Earshot sound overhaul (audio sprite) | All game SFX (curtain, cards, claims, wins, fails) | Author-time `earshot make --spec` → `public/sfx/sprite.{webm,mp3}` + `sprite.json`; gesture-unlocked `AudioContext` + ±6% pitch jitter | Accepted direction (locked in; Outcome 6; keep Web Audio fallback only for sounds earshot lacks, e.g. clown honk/sad trombone) |
| Emoji & public-domain portraits | Card readability & character charm | `deck.js` `EMO` (130), `art/` (16 portraits) | Applied (in-round rendering check pending E2E pass) |
| Snappy DOM/network feel | Fast updates during live Discord rounds | WebSocket push + reduced full-DOM redraws | Accepted (in plan Outcomes 2 & 5) |

*Scope note:* Extra polish outside these accepted items (soundboards, timers, redesign prototypes, self-hosted fonts unless requested) stays **out of scope**.

## Source map

- [COPYWRITING.md](COPYWRITING.md) — Discord/friend-group audience, playful host tone, and non-spoiler rules.
- [docs/SPEC.md](docs/SPEC.md) — palette tokens, settled visual identity, audio sprite plan, and easy-win boundary.
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — ordered outcomes and execution authority.
- [assets/icon.svg](assets/icon.svg) — canonical vector favicon/app icon matching the stage.
- [earshot](https://github.com/Leonxlnx/earshot) — MIT-licensed CPU-only SFX generator (922 designs, CC0/PD learned recordings) used offline to build `public/sfx/`.
