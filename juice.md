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
| Playful card physics & reveals | Round transitions, claims, swaps, wins | `curtain`, `slap`, `flip`, `stamp`, `party`, `antics` | Accepted direction; fix unmounted `slap()` timeout during implementation |
| Emoji & public-domain portraits | Card readability & character charm | `deck.js` `EMO` (130), `art/` (16 portraits) | Applied (in-round rendering check pending E2E pass) |
| Gesture-unlocked opening foley | Clean first-load sound & zero console warnings | `AudioContext` + `slap()` | Idea (in plan Outcome 5) |
| Snappy DOM/network feel | Fast updates during live Discord rounds | WebSocket push + reduced full-DOM redraws | Idea (in plan Outcomes 2 & 5) |

*Scope note:* Extra polish ideas outside the agreed easy wins (extra soundboards, timers, redesign prototypes) are **out of scope** per Tyler's grill direction.

## Source map

- [COPYWRITING.md](COPYWRITING.md) — Discord/friend-group audience, playful host tone, and non-spoiler rules.
- [docs/SPEC.md](docs/SPEC.md) — palette tokens, settled visual identity, and performance/easy-win boundary.
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — ordered outcomes and execution authority.
- [assets/icon.svg](assets/icon.svg) — canonical vector favicon/app icon matching the stage.
