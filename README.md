# PTCG Learn

Pokemon Trading Card Game learning environment for kids. Built so a seven-year-old and a ten-year-old can play each other on one iPad, learn the rules as they go, and actually finish games without an adult babysitting.

## Vision

A static, offline-first web app (no server, no logins, no accounts) that runs in iPad Safari. One iPad held north-south (portrait). Each player occupies their own half of the screen — hand, bench, and active Pokemon along their edge, rotated 180 degrees so text is upright for them. The shared middle holds the active Pokemon battle area and prize cards. Nobody passes the device. Everything is fully revealed to both players — this is about learning the game, not strategy.

Version 0.2 idea (do NOT build yet, just note it): tie in a voice module (Web Speech API) that reads rule tips and instructions aloud so a kid who can't read well can still play. Include a replay control so any spoken instruction can be re-heard on demand.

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
10. **Automated test loop (required).** A headless runner that plays complete games — random shuffles of the same starter decks, or procedurally generated balanced decks — and asserts that every rule is followed: legal-move gating, energy limits, evolution legality, prize card accounting, knockout and win conditions, turn order. This is the acceptance test: an agent (Claude, Codex, Grok, whatever) must be able to run it unattended and get a pass/fail. Target usability: a seven-year-old who has never played can finish a game.
11. **Sound effects.** Easy wins only — short Web Audio API blips for attacks, energy attachment, evolution, and win. If it adds meaningful complexity, skip it; don't block the build.
12. **Parent controls.** A simple reset/restart control to start a fresh match without menu diving. Optional: a pacing toggle (slower tips, larger text) to bridge the seven-year-old and ten-year-old gap.
13. **Save state.** Mid-game snapshot so an interrupted match (dinner, etc.) can be resumed. Local only — no accounts.

## Research mandate (do this FIRST, before writing app code)

Before building, research and document findings in `docs/RESEARCH.md`:

- Re-evaluate whether any existing open-source Pokemon TCG engine can be reused as a browser-native library (candidates found so far: travtrego/ryuu-play `@ptcg/common` Rules/CardManager, alexrosrgz/PokTCG 1999-format engine, bcollazo/deckgym-core Rust engine for PTCG Pocket, gemelom/ptcg-engine Python). Check whether any can run fully client-side with no server. If none fit, justify building a minimal custom state machine.
- Check TCGdex API/database licensing and whether card JSON + images can be bundled offline.
- Survey kid-friendly TCG tutorial UX patterns (e.g. Pokemon TCG Battle Academy physical product, Pokemon TCG Live tutorial) for tip-placement and progressive disclosure ideas.
- Confirm Web Speech API availability and autoplay constraints in iPad Safari for the future voice layer.
- Produce a recommendation: reuse vs. build, with a proposed file/folder structure and a milestone plan (v0.1 playable core, v0.2 voice, v0.3 expanded card pool).

## Build order for the coding agent

1. `docs/RESEARCH.md` — findings and recommendation.
2. Scaffold (Vite + TS + Tailwind), static-export config.
3. `src/rules/` — pure TypeScript rules engine: card types, game state, action validation, turn loop, win conditions. No DOM. Unit-tested.
4. `src/data/` — original starter deck JSON (TCGdex-compatible shape, balanced, no copyrighted text).
5. `src/ui/` — north-south split layout, rotated player panels, drag-and-drop with rules gating, rule-tip popups, sound hooks, parent reset, save/resume.
6. `src/ai/` or `scripts/` — unattended full-game runner for agent self-testing (random seeds, generated decks, rule assertions).
7. README quick-start: clone, npm install, npm run dev, open on iPad via local IP.

## Out of scope for v1

- Voice module (v0.2) — but design the tip system now so spoken text can plug in later.
- Online multiplayer, accounts, persistence beyond local save state, deck builders.
- Copyrighted card text or artwork at any scale.

## Origin

Requirements gathered via voice conversation with the project owner (Tim Ryner) on 2026-12-20. Engine research and open-source survey performed by Grok during that session; see commit history for the research notes if preserved.
