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
| Jester-show stage & mascot | Layout, curtains, cards, colors | `public/style.css`, `public/app.js`, `public/assets/icon.svg` | Accepted & applied (desktop `1280×820` & mobile `390×844` verified live-equivalent) |
| Playful card physics & reveals | Round transitions, claims, swaps, wins | `curtain`, `slap`, `flip`, `stamp`, `party`, `antics` | Accepted & applied (unmounted `slap()` guarded) |
| Claim spotlight & reactive faces | `"I guessed mine!"`, `Yes`, `Nope`, win states | All-jesters-stare pupils, spotlight cone, `#rays` pause, X-eyes/droopy bells, happy squint eyes + tiny crown | Accepted & applied (awaiting hands-on playtest inspection) |
| Paper physics, tilts & origin confetti | Card slap, swap, 5-pick fan, win burst | Resting tilts (`-2.5°..+2.5°`), `3px` bump + dust puff, flick-on-swap, 5-card fan/launch, winner-`HAT`-color confetti burst | Accepted & applied (awaiting hands-on playtest inspection) |
| Honk fidget toy & mobile haptics | Idle jester tapping while muted in Discord | Nose flash, squash/stretch, bell whip, gesture-gated `navigator.vibrate` | Accepted & applied (zero load warnings verified) |
| Earshot sound overhaul (audio sprite) | All game SFX (curtain, cards, claims, wins, fails) | `public/sfx/sprite.{webm,mp3,json}` (16 clean cues via `earshot`); gesture-unlocked `AudioContext`, MP3 decode fallback, ±6% pitch jitter | Accepted & applied (all 16 cues audited `clean`; audible ear check pending) |
| Real card pictures | Card readability & character charm | `public/art/` (1,640 WebP pictures, ~19 KB each) + `manifest.js` credits; `public/deck.js` `EMO` (130) as the fallback for anything a picture can't show | Accepted & applied (all cards pictured; a wrong subject is a defect, an emoji is acceptable) |
| Snappy DOM/network feel | Fast updates during live Discord rounds | WebSocket push + targeted `patchPic()` updates | Accepted & applied (E2E verified) |

*Scope note:* Extra polish outside these accepted items (soundboards, timers, redesign prototypes, self-hosted fonts unless requested) stays **out of scope**.

## Source map

- [COPYWRITING.md](COPYWRITING.md) — Discord/friend-group audience, playful host tone, and non-spoiler rules.
- [docs/SPEC.md](docs/SPEC.md) — palette tokens, settled visual identity, audio sprite plan, and easy-win boundary.
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — ordered outcomes and execution authority.
- [public/assets/icon.svg](public/assets/icon.svg) — canonical vector favicon/app icon matching the stage.
- [earshot](https://github.com/Leonxlnx/earshot) — MIT-licensed CPU-only SFX generator (922 designs, CC0/PD learned recordings) used offline to build `public/sfx/`.
