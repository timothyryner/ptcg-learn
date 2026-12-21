# Research

Checked 2026-12-20.

## Recommendation: build a small engine

| Candidate | Language, licence | Why not |
| --- | --- | --- |
| [keeshii/ryuu-play](https://github.com/keeshii/ryuu-play) `@ptcg/common` (the original of `travtrego/ryuu-play`) | TypeScript, MIT | The only real option. It is a shared library for a server-based simulator, with the full modern rules and real card names. We would adapt it to original cards, add plain-language refusals to every rule and keep hold of code we did not write |
| [alexrosrgz/PokTCG](https://github.com/alexrosrgz/PokTCG) | Python, MIT | Not browser code; 1999 rules (Weakness, first turn and Trainers differ from today's game) |
| [gemelom/ptcg-engine](https://github.com/gemelom/ptcg-engine) | Python, MIT | Not browser code |
| [bcollazo/deckgym-core](https://github.com/bcollazo/deckgym-core) | Rust, AGPL-3.0 | Could compile to WebAssembly, but it plays TCG Pocket (20 cards, points, no Prizes) and AGPL would bind the whole game |

The rules we need fit in one file. The hard part of this project is the "why not" messages, and those have to live inside the rules.

## Card data

[TCGdex's database](https://github.com/tcgdex/cards-database) is MIT and its API needs no key. That licence covers the data project; it does not hand over The Pokémon Company's rights in card text or images. So this build bundles neither. Cards are original and use the field names seen in a live API reply (`category`, `hp`, `types`, `evolveFrom`, `stage`, `attacks[].cost/name/effect/damage`, `weaknesses[].value`, `retreat`). One extra field, `script`, tells the engine what an effect does.

## Teaching

[Battle Academy](https://www.gamesradar.com/pokemon-battle-academy-review), the official beginner box, uses simple decks, a shorter guided game, and then lets players loose. Taken from that: a 3-Prize Quick game, no Abilities or Tools, one tip at a time, and a coach that is always there rather than a tutorial to sit through.

## iPad Safari

- **Speech:** `speechSynthesis` needs a tap first and [voices vary by iOS version](https://developer.apple.com/forums/thread/764438). v0.2 should unlock on Start and prefer `localService` voices. Every tip already goes through `src/learn/speech.ts`.
- **Offline:** service workers need `https` (or localhost). A LAN address will not cache.
- **Old iPads:** Tailwind 4 requires Safari 16.4. Hand-me-down iPads often stop at iPadOS 15, so the styles are plain CSS and the build targets Safari 15.

## Known failures and the test that watches for each

| Failure in real products | Our test |
| --- | --- |
| Valid cards cannot be picked in a search ([still on the PTCGL tracker](https://community.pokemon.com/en-us/discussion/23664/pokemon-tcg-live-known-issues-tracker-updated-04-24-26)) | `engine.test`: every matching card in the deck is picked, every other refused. `game.spec`: the picker by touch |
| Stuck draw | `engine.test`: draw, last card, empty deck. Simulator fails if a player has no legal move |
| Prize drift | `checkTransition`: Prizes only change with a Prize event, one owed per knockout |
| Condition order | `engine.test`: Poisoned, Burned, Asleep, Paralyzed; Confused only on attack |
| Evolution clears conditions, keeps damage | `engine.test` asserts both |
| Lost or copied cards | `checkInvariants` after every move: 60 each, no uid twice, every card with its owner |
| Tests that cheat | Bots only see `legalActions` and only move through `apply` |
| Infinite loops | 3,000-move budget per match; a skipped turn is its own failure |
| Bugs after many games | `repeat.test`: match 1 is identical after 200 others |

## Milestones

v0.1 and the deck chooser are this build. v0.2 voice, with replay on the existing ↻ button. v0.3 more cards.
