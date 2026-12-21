# PTCG Learn

Pokemon Trading Card Game learning environment for kids. Built so a seven-year-old and a ten-year-old can play each other on one iPad, learn the rules as they go, and actually finish games without an adult babysitting.

## Vision

A static, offline-first web app (no server, no logins, no accounts) that runs in iPad Safari. One iPad held north-south (portrait). Each player occupies their own half of the screen — hand, bench, and active Pokemon along their edge, rotated 180 degrees so text is upright for them. The shared middle holds the active Pokemon battle area and prize cards. Nobody passes the device. Everything is fully revealed to both players — this is about learning the game, not strategy.

Version 0.2 idea (do NOT build yet, just note it): tie in a voice module (Web Speech API) that reads rule tips and instructions aloud so a kid who can't read well can still play.

## Requirements (from the human)

1. **Local-only runtime.** Static site. No backend, no database, no auth, no network calls at runtime. Clone or download, open index.html, it works. Must also be servable over a local network address if both kids ever get separate devices, but v1 is single-iPad.
2. **North-south split layout.** Portrait orientation. Player 1's UI along the bottom edge, Player 2's UI along the top edge (rotated 180 deg). Active Pokemon and prize cards in the center. Cards can be small — this is a learning tool, not a showcase.
3. **Rules-gated interaction.** The rules engine is the source of truth. UI only exposes *legal* actions as tappable/draggable elements. Illegal drops are rejected with a short one-line explanation of why (e.g. "needs 2 Grass energy"). The engine must understand: turn structure (draw, attach energy, play Basic Pokemon or evolve, attack, retreat, end turn), prize cards, knockouts, win conditions (take last prize / opponent has no Pokemon), and energy attachment limits (one energy per turn).
4. **Learning layer.** Every allowed or rejected action can surface a brief rule tip that fades after a few seconds. Tips should be plain-English, kid-friendly, and reference the actual rule being applied.
5. **Drag-and-drop card movement** for playing Pokemon, attaching energy, evolving, and attacking. Visual feedback for legal targets.
6. **Pass-and-play is NOT needed** — both players see the board simultaneously. Turn indicator shows whose turn it is; only that player's cards are interactive.
7. **Full reveal.** No hidden information. Opponent's hand, deck, and discard are visible. Simplifies state and matches the learning goal.
8. **Starter card pool.** Hardcode a small curated set (roughly 20 cards) sufficient for two playable beginner decks — enough Basic, Stage 1, Stage 2 lines, Trainer cards, and Energy to demonstrate evolution and attacking. Card data shape should be compatible with TCGdex JSON (https://tcgdex.dev) so the pool can grow later by pulling from that database.
9. **Tech stack lean.** Vanilla or minimal framework. Prefer Vite + TypeScript + Tailwind if scaffolding; must produce a static build. No React Server Components, no SSR, no auth libraries.
10. **Testing.** Include a way to auto-play or simulate a full game (scripted or bot-driven) so Claude/Codex agents can verify rules without a human present. A headless test that runs a complete match and asserts win conditions is the acceptance test.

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
4. `src/data/` — hardcoded starter deck JSON (TCGdex-compatible shape).
5. `src/ui/` — north-south split layout, rotated player panels, drag-and-drop with rules gating, rule-tip popups.
6. `src/ai/` or `scripts/` — scripted/bot full-game runner for agent self-testing.
7. README quick-start: clone, npm install, npm run dev, open on iPad via local IP.

## Out of scope for v1

- Voice module (v0.2).
- Online multiplayer, accounts, persistence, deck builders, card images beyond placeholders (can use TCGdex art URLs if license allows; otherwise colored placeholders with names).
- Any Pokemon copyrighted card text verbatim at scale — starter pool should be minimal and transformative for learning; flag this for legal review.

## Origin

Requirements gathered via voice conversation with the project owner (Tim Ryner) on 2026-12-20. Engine research and open-source survey performed by Grok during that session; see commit history for the research notes if preserved.
