# PTCG Learn

Pokemon Trading Card Game learning environment for kids. Built so a seven-year-old and a ten-year-old can play each other on one iPad, learn the rules as they go, and actually finish games without an adult babysitting.

## Vision

A static, offline-first web app (no server, no logins, no accounts) that runs in iPad Safari. One iPad held north-south (portrait). Each player occupies their own half of the screen — hand, bench, and active Pokemon along their edge, rotated 180 degrees so text is upright for them. The shared middle holds the active Pokemon battle area and prize cards. Nobody passes the device. Everything is fully revealed to both players — this is about learning the game, not strategy.

Version 0.2 idea (do NOT build yet, just note it): tie in a voice module (Web Speech API) that reads rule tips and instructions aloud so a kid who can't read well can still play. Include a replay control so any spoken instruction can be re-heard on demand.

## Visual design bar

The app must be visually compelling but not overdone. Clean, warm, kid-friendly UI: generous touch targets, clear color coding by energy type, readable type labels, subtle animations on legal drops and attacks, and a board that feels like a game rather than a spreadsheet. Placeholders are fine for v1 card art (colored shapes with names), but layout, spacing, contrast, and motion should feel polished from day one. Agents should treat visual quality as a first-class requirement alongside rules correctness — a game that plays perfectly but looks like a prototype loses the face-off.

## Multi-agent build protocol (READ THIS FIRST)

This repository is the single source of truth for requirements. Multiple coding agents (Claude, Codex, Grok, or others) will each build their own implementation in separate folders or branches:

- `builds/claude/` — Claude's implementation
- `builds/codex/` — Codex's implementation
- `builds/grok/` — Grok's implementation
- Additional agents use `builds/<agent-name>/`

Rules for every agent:

1. **Do not modify this root README.** It is the shared spec. Put agent-specific notes in your own build folder's README.
2. **Do your own research first** — the RESEARCH mandate below is a starting point, not a substitute. Document your findings in `builds/<agent>/docs/RESEARCH.md` before writing game code.
3. **Follow the TESTING MANDATE** exactly. Your build is not done until the full test suite passes unattended.
4. **Stay in your folder.** No cross-contamination between builds. Shared dependencies (if any) live in the root, clearly labeled.
5. **All builds must be static-exportable** (Vite + TS + Tailwind preferred) so any build can be opened on the iPad via a local IP with zero config.

### Face-off and merge process

At the end, each build is evaluated on: rules correctness (test suite pass rate), visual polish, iPad usability, code clarity, and learning-layer quality (tip clarity, pacing). The winning build (or a composite) becomes the canonical implementation, promoted to the repo root. Features from non-winning builds that are worth keeping get ported deliberately — nothing is thrown away without review. The root README stays the spec regardless of which build wins.

## Requirements (from the human)

1. **Local-only runtime.** Static site. No backend, no database, no auth, no network calls at runtime. Clone or download, open index.html, it works. Must also be servable over a local network address if both kids ever get separate devices, but v1 is single-iPad.
2. **North-south split layout.** Portrait orientation. Player 1's UI along the bottom edge, Player 2's UI along the top edge (rotated 180 deg). Active Pokemon and prize cards in the center. Cards can be small — this is a learning tool, not a showcase.
3. **Rules-gated interaction.** The rules engine is the source of truth. UI only exposes *legal* actions as tappable/draggable elements. Illegal drops are rejected with a short one-line explanation of why (e.g. "needs 2 Grass energy"). The engine must understand: turn structure (draw, attach energy, play Basic Pokemon or evolve, attack, retreat, end turn), prize cards, knockouts, win conditions (take last prize / opponent has no Pokemon), and energy attachment limits (one energy per turn).
4. **Learning layer.** Every allowed or rejected action can surface a brief rule tip that fades after a few seconds. Tips should be plain-English, kid-friendly, and reference the actual rule being applied. Spoken instructions (v0.2) must be replayable on demand.
5. **Drag-and-drop card movement** for playing Pokemon, attaching energy, evolving, and attacking. Visual feedback for legal targets.
6. **Simultaneous board view.** Both players see the board at once. Turn indicator shows whose turn it is; only that player's cards are interactive. No pass-and-play.
7. **Full reveal.** No hidden information. Opponent's hand, deck, and discard are visible. Simplifies state and matches the learning goal.
8. **Original card content.** Do NOT copy copyrighted card text or artwork. Design an original, balanced card pool (roughly 20 cards) with our own names, types, attacks, and energy costs. Balance requirement: no single card is overpowered; both starter decks should be roughly even. Card data shape should be TCGdex-compatible (https://tcgdex.dev) so the pool can grow later from that database if licensing ever allows.
9. **Tech stack lean.** Vanilla or minimal framework. Prefer Vite + TypeScript + Tailwind if scaffolding; must produce a static build. No React Server Components, no SSR, no auth libraries.
10. **Automated test loop (required, and it must be as thorough as the game itself).** See TESTING MANDATE below.
11. **Sound effects.** Easy wins only — short Web Audio API blips for attacks, energy attachment, evolution, and win. If it adds meaningful complexity, skip it; don't block the build.
12. **Parent controls.** A simple reset/restart control to start a fresh match without menu diving. Optional: a pacing toggle (slower tips, larger text) to bridge the seven-year-old and ten-year-old gap.
13. **Save state.** Mid-game snapshot so an interrupted match (dinner, etc.) can be resumed. Local only — no accounts.

## TESTING MANDATE (read this before writing any game code)

Research into real Pokemon TCG digital products (Pokemon TCG Live, the original Game Boy game) shows the bugs that actually ship are almost never in the happy path. They are in state transitions, card accounting, and special-condition ordering. The test loop must therefore be a first-class subsystem — comparable in size to the rules engine — not an afterthought.

### What real products got wrong (study these failure modes)

- **Card selection during search/filter actions** broke in PTCGL for years: players unable to select valid cards from a filtered deck view, causing match-outcome-changing bugs that QA could not reproduce because they only appeared on repeat play with accumulated state.
- **Stuck draw steps**: a card gets half-drawn and the game hangs; players must concede.
- **Prize card counter drift**: effects that modify prize counts silently inflate or deflate the prize total.
- **Special-condition ordering**: Poison, Burn, Asleep, Paralyzed must resolve in a fixed sequence during Pokemon Checkup; Confusion resolves at attack time, not checkup. Getting this order wrong produces silent rule violations.
- **Evolution clearing conditions but retaining damage**: evolving removes all special conditions but damage counters stay — tests must assert both.
- **Card conservation**: every card in the game must always be accountable (deck + hand + bench + active + discard + prizes = 60). Any test that cannot reconcile the full card count has a leak.
- **AI cheating in tests**: a test bot that sees the opponent's hidden hand will always find legal escapes and mask bugs. Our game is full-reveal, but the test harness must still only act through the public action API — never by mutating state directly — or it validates nothing.
- **Infinite loops**: simulations need a hard move budget per game. If the budget is consumed without a terminal state, the test fails. This catches turn-transition bugs where "next player" logic skips a seat.
- **Repeat-play state collisions**: bugs that only appear after N games (stale references, uncleared listeners, accumulated markers) require the harness to run hundreds of seeded matches, not one.

### Required test suite

1. **Unit tests for the rules engine** (pure functions, no DOM): every action type — draw, attach, play, evolve, attack, retreat, end turn — with valid and invalid inputs, asserting both the resulting state and the rejection reason.
2. **Invariant tests run after every single action in every simulation**:
   - Card conservation: deck + hand + bench + active + discard + prizes == 60 for each player.
   - No duplicate card instances across zones.
   - Active Pokemon always exists unless the player has zero Pokemon in play (terminal).
   - Prize count matches actual prize cards; deck size decreases only on draws.
   - Energy attached per turn <= 1.
   - Only one Supporter per turn (if Supporters are in the starter pool).
   - Special conditions only on Active Pokemon; bench Pokemon have none.
   - Damage counters never exceed HP; KO triggers prize draw exactly once.
3. **Full-match simulations**: at least 500 seeded runs using (a) the two starter decks in random shuffles and (b) procedurally generated balanced decks. Each run must reach a terminal win condition. Assert: correct winner by prize count or empty-bench rule, no hangs, no illegal states.
4. **Adversarial bot**: a bot that plays *only* through the legal-action API (same gate the UI uses), deliberately trying illegal moves to confirm they are rejected with correct messages. This is the regression net for the rules gate itself.
5. **UI smoke tests** (Playwright or equivalent, headless): load the page, assert both player panels render, assert only the active player's cards are interactive, simulate a drag of a legal card and an illegal card, assert the tip popup appears and fades, assert reset and save/resume round-trip.
6. **iPad Safari checklist** (manual or automated where possible): portrait orientation, 180-degree rotation legibility, touch targets sized for small fingers, offline load with no network.
7. **Seed replay**: every failed simulation must be reproducible from its seed. Log seeds on failure.

### Acceptance bar

An agent (Claude, Codex, Grok) runs the full suite unattended. All invariant tests pass across 500+ seeded matches. UI smoke tests pass headless. The README's quick-start gets a seven-year-old through a complete game with zero adult intervention beyond handing them the iPad.

## Research mandate (do this FIRST, before writing app code)

Before building, research and document findings in `builds/<agent>/docs/RESEARCH.md`:

- Re-evaluate whether any existing open-source Pokemon TCG engine can be reused as a browser-native library (candidates found so far: travtrego/ryuu-play `@ptcg/common` Rules/CardManager, alexrosrgz/PokTCG 1999-format engine, bcollazo/deckgym-core Rust engine for PTCG Pocket, gemelom/ptcg-engine Python). Check whether any can run fully client-side with no server. If none fit, justify building a minimal custom state machine.
- Check TCGdex API/database licensing and whether card JSON + images can be bundled offline.
- Survey kid-friendly TCG tutorial UX patterns (e.g. Pokemon TCG Battle Academy physical product, Pokemon TCG Live tutorial) for tip-placement and progressive disclosure ideas.
- Confirm Web Speech API availability and autoplay constraints in iPad Safari for the future voice layer.
- Study the failure modes listed in the TESTING MANDATE (sourced from PTCGL community bug reports and card-game QA postmostems) and map each one to a concrete test.
- Produce a recommendation: reuse vs. build, with a proposed file/folder structure and a milestone plan (v0.1 playable core, v0.2 voice, v0.3 expanded card pool).

## Build order for the coding agent

1. `builds/<agent>/docs/RESEARCH.md` — findings and recommendation, including the test-to-failure-mode mapping.
2. Scaffold (Vite + TS + Tailwind), static-export config, inside `builds/<agent>/`.
3. `src/rules/` — pure TypeScript rules engine: card types, game state, action validation, turn loop, win conditions, special-condition checkup ordering. No DOM. Unit-tested first.
4. `src/data/` — original starter deck JSON (TCGdex-compatible shape, balanced, no copyrighted text).
5. `src/ui/` — north-south split layout, rotated player panels, drag-and-drop with rules gating, rule-tip popups, sound hooks, parent reset, save/resume.
6. `src/ai/` or `scripts/` — unattended full-game runner + adversarial bot + invariant checker + seeded replay logger.
7. `tests/` — the full suite from the TESTING MANDATE.
8. Build-folder README: quick-start (clone, npm install, npm run dev, open on iPad via local IP) and `npm test` for the unattended loop.

## Out of scope for v1

- Voice module (v0.2) — but design the tip system now so spoken text can plug in later.
- Online multiplayer, accounts, persistence beyond local save state, deck builders.
- Copyrighted card text or artwork at any scale.
- Special conditions beyond a minimal subset (Poison and maybe one coin-flip condition) if they threaten the v1 timeline — but if included, the checkup ordering tests are mandatory.

## Origin

Requirements gathered via voice conversation with the project owner (Tim Ryner) on 2026-12-20. Engine research and open-source survey performed by Grok during that session; failure-mode research added 2026-12-20 from PTCGL community bug reports and card-game QA postmortems. Visual design bar and multi-agent protocol added 2026-12-20.
