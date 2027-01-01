# Juice compass

Compact creative direction for **Guess your character** (distill mode). Fixed design and scope live in [docs/SPEC.md](docs/SPEC.md); work order and authority live in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md); audience and voice live in [COPYWRITING.md](COPYWRITING.md).

## Creative compass

*Working synthesis grounded in the existing game UI, `COPYWRITING.md`, and Tyler's request for polish and a matching favicon.*

The game should feel like a **bright, cheeky tabletop theater show** — velvet curtains parting on a sunlit stage, paper cards slapped onto grinning jesters, chunky spring-loaded buttons, and short bursts of synthesized comedy when someone nails a guess or whiffs.

- **Restraint during active questioning:** When players are thinking and talking out loud, the stage stays clear, high-contrast, and legible from across a table or phone screen; ambient jester bobbing stays gentle and never obscures card text.
- **Payoff on transitions and reveals:** Curtain wipes, card slaps/flips, confetti bursts, and stamps belong at round boundaries, claims, and victories — moments players actually celebrate together.
- **Cohesive craft across surfaces:** The jester-hat-and-`?`-card icon (`assets/icon.svg`), bold plum outlines (`#2b1033`), sunburst gold (`#ffc928`), and rounded chunky typography tie the browser tab, T3 Code sidebar, README, and live stage into one toybox.
- **Accessibility boundary:** Respect `prefers-reduced-motion: reduce` cleanly and keep hidden cards strictly hidden.

## Relevant directions

| Direction | Read / applies when | Scope | State |
| --- | --- | --- | --- |
| Theatrical stage framing & mascot | Layout, curtains, card framing, icon updates | `style.css`, `app.js`, `one.html`, `assets/icon.svg` | Applied (inspected at `1280x820` & `390x844`; favicon shown inline, owner feedback pending) |
| Playful card physics & reveals | Transitions, claims, swaps, win/wrong feedback | `app.js` / `one.html` animations (`curtain`, `slap`, `flip`, `stamp`, `party`, `antics`) | Applied (existing code; live motion not yet interactively inspected) |
| Emoji & public-domain portraits | Card readability & personality without user uploads | `deck.js` `EMO`, `art/` (16 portraits), `one.html` emoji rendering | Applied (deck parity verified; in-round rendering not yet visually checked) |
| Gesture-unlocked opening foley | Audio polish & zero console noise on load | `app.js` / `one.html` `AudioContext` + `slap()` | Idea (locked into plan item 2; not implemented) |
| Starter question spark | Helping stalled/first-time players mid-round | Surfacing `deck.js` `IDEAS` (30 questions) in Notes/lobby | Idea (locked into plan item 6; not implemented) |
| Offline-consistent display type | Preserving `Lilita One` / `Nunito Sans` warmth offline | Self-hosted `.woff2` fonts (plan item 7) | Idea (not implemented) |

*Note on states:* “Applied” means present in commit `89b6734`; “Idea” means proposed and locked into the plan for Tyler's review — none are marked “Accepted” until Tyler confirms them.

## Source map

- [COPYWRITING.md](COPYWRITING.md) — tone, plain game-show voice, and non-spoiler boundaries.
- [docs/SPEC.md](docs/SPEC.md) — palette tokens, protected mascot/art constraints, and responsive bounds.
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — locked-in polish items and execution authority.
- [assets/icon.svg](assets/icon.svg) — canonical vector favicon/app icon matching the stage palette.
