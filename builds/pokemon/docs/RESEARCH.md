# PokemonBot Research — PTCG Learn v0.1

Research completed before application code. Canonical spec: repo-root `README.md`. This document lives in `builds/pokemon/docs/` per the isolated-build rule.

## (a) Open-source Pokemon TCG engine evaluation

Goal: a rules engine that runs **fully client-side in iPad Safari**, with **no server**, **no network at runtime**, original cards, and a public legal-action API the UI and tests share.

The spec names `travtrego/ryuu-play`. That GitHub path does not currently resolve. The live TypeScript simulator matching `@ptcg/common` is **[keeshii/ryuu-play](https://github.com/keeshii/ryuu-play)** (MIT). Evaluation below uses that project.

### travtrego/ryuu-play → keeshii/ryuu-play (`@ptcg/common`)

| Axis | Finding |
| --- | --- |
| Architecture | Monorepo: `@ptcg/common` (types, Store/Reducer, CardManager, Rules), `@ptcg/sets` (~1000 copyrighted card implementations), `@ptcg/server` (SQLite/MySQL + websockets), `@ptcg/play` (Angular client), `@ptcg/simple-bot`. Game logic is server-authoritative; the client renders sanitized state. |
| Runtime | Node 18+, npm workspaces, a database, websocket server. Card images download on first server start. |
| License | MIT for the code. Bundled card names, text, and scans are Pokemon IP. |
| Fit | **Poor.** `@ptcg/common` is TypeScript and conceptually close (immutable-ish state, actions, prompts), but it is wired to a prompt/effect graph, hidden-information sanitizer, and server session model. Extracting it for a static iPad page would mean rewriting setup, hidden-info, card implementations, and the Angular client. Intermediate prompt states (e.g. “you played a search card; now pick”) are a known AI/client complexity. |

### alexrosrgz/PokTCG

| Axis | Finding |
| --- | --- |
| Architecture | Python engine + genetic deck optimizer for **1999 Base–Fossil** rules. FastAPI web UI at localhost:8000. Card JSON from `PokemonTCG/pokemon-tcg-data`. |
| Runtime | Python 3, FastAPI server. Not a browser library. |
| License | MIT for code. Card data/images are Pokemon IP. |
| Fit | **None for v0.1.** Wrong language, wrong era rules, requires a server, ships copyrighted card data. |

### bcollazo/deckgym-core

| Axis | Finding |
| --- | --- |
| Architecture | High-performance **Rust** engine for **Pokemon TCG Pocket** (different rules: 20-card decks, energy zone, no retreat cost in the same form). CLI + TUI. Powers deckgym.com. |
| Runtime | Native Rust. No published WASM/`wasm32` target. CI builds native only. |
| License | **AGPL-3.0** — copyleft would infect a static kids’ app distribution. |
| Fit | **None.** Wrong game, AGPL, no browser runtime. |

### gemelom/ptcg-engine

| Axis | Finding |
| --- | --- |
| Architecture | Deterministic, headless **Python 3.12+** Gym-like engine (`reset` / `step` / `raw_available_actions`). Hidden-information observations. CLI play. |
| Runtime | Python + `uv`. Not embeddable in iPad Safari without a Python runtime or a full rewrite. |
| License | MIT. Bundled decks (`charizard_ex`, etc.) are copyrighted card identities. |
| Fit | **None as a library.** The public legal-action + seed pattern is worth copying; the runtime is not. |

### Verdict: build a minimal custom pure-TypeScript state machine

None of the four candidates can run as a static, offline, iPad Safari page with original cards and zero network. The closest (`@ptcg/common`) still assumes a Node server, hidden information, and copyrighted sets.

**Recommendation: build.** A small immutable TypeScript engine with:

- seeded PRNG
- `getLegalActions` / `validateAction` / `applyAction` as the only mutation gate
- original ~20-card pool
- structured `RuleTip` events for the later voice layer

This matches the spec’s lean stack (Vite + TypeScript + Tailwind, static export) and keeps the TESTING MANDATE enforceable: tests and UI call the same functions.

## (b) TCGdex licensing and offline bundling

Sources: [tcgdex.dev](https://tcgdex.dev), [tcgdex/cards-database LICENSE](https://github.com/tcgdex/cards-database/blob/master/LICENSE) (MIT), [TCGdex terms](https://tcgdex.net/terms-and-conditions), [Pokemon IP policy](https://support.pokemon.com/hc/en-us/articles/360000634094).

**Two different licenses apply:**

1. **API / schema / database software** — TCGdex publishes the cards database under the **MIT License**. Field names (`id`, `localId`, `name`, `category`, `hp`, `types`, `stage`, `evolveFrom`, `attacks`, `weaknesses`, `resistances`, `retreat`) are a reusable JSON shape. Using that *shape* for original cards is fine and is what the spec asks for.
2. **Card text, names, and art** — TCGdex terms state that “Pokémon card information and images are licensed by The Pokémon Company.” The Pokemon Company asks projects not to use Pokemon IP (characters, names, designs). MIT on the database repo does **not** grant rights to reprint Furret’s attack text or card scans.

**Offline bundle:**

- Card **JSON metadata** from TCGdex could technically be cached, but it is still copyrighted Pokemon card text. Bundling it in this kids’ app would violate the spec’s “original card content” rule.
- Card **images** live on `assets.tcgdex.net`. Redistributing those scans is copyright infringement regardless of MIT. Offline image bundling is not allowed.
- Runtime calls to `api.tcgdex.net` would also violate “zero network requests at runtime.”

**v0.1 decision:** ship original cards in TCGdex-compatible JSON, with original names, original effect text, and inline SVG art. Keep the schema so a future licensed pool could drop in. Do not call TCGdex at runtime. Do not bundle official card JSON or images.

## (c) Kid-friendly TCG tutorial UX

Studied: Pokemon TCG Battle Academy 2024 rulebook (scripted tutorial, then advanced setup), Pokemon TCG Live’s six tutorial battles and Professor Fir’s Learning Lab, and parent-facing “teach in ten minutes” guides.

Patterns that transfer to a shared iPad:

| Pattern | Source | v0.1 application |
| --- | --- | --- |
| Teach the turn, not the whole rulebook | Battle Academy / Learning Lab | Tips fire **when the rule is applied**, not as a wall of text at boot. |
| Hands face up | Battle Academy tutorial | Full reveal of both hands, decks, prizes, discard. |
| One rule at a time | Live tutorial battles | One-line tip popup; previous tip fades. Replay button kept for v0.2 speech. |
| Progressive disclosure | Learning Lab classrooms | Setup tips first (pick a Basic), then energy, then evolution, then checkup. |
| Readability at arm’s length | iPad portrait, two kids | Large type, type-color chips, ≥44px targets, Player 2 rotated 180°. |
| Bridge 7 and 10 | Spec requirement 12 | Pacing toggle: slower fade + larger text for the younger player. |
| Instant “why not?” | Kids tap illegal things | Engine rejection reason shown as a kid-friendly one-liner (“Needs 2 Leaf Energy”). |
| Short games | Battle Academy tutorial uses fewer prizes | v0.1 keeps 6 prizes (full rules) but starter decks are simple so games finish. |

Tip placement: a **center toast** in the shared arena, readable from both edges, plus a last-tip / replay control that does not require menu diving. Tips never cover the Active Pokemon.

## (d) Web Speech API on iPad Safari (v0.2) and v0.1 tip plumbing

**Availability:** `window.speechSynthesis` exists on iPad Safari. Voices load via `getVoices()`; Safari often has them ready synchronously, unlike Chrome’s `voiceschanged` event. iOS reports many voices but typically exposes **one usable voice per locale**.

**Autoplay / gesture:**

- The first `speechSynthesis.speak()` on iPad Safari must run **synchronously inside a user gesture** (`click` / `touchend`). `touchstart` is not a trusted activation.
- After that unlock, later utterances may run from timers.
- A silent unlock (`speak(new SpeechSynthesisUtterance(''))`) on first tap is the usual workaround.
- The hardware mute switch can silence speech.
- Page reload requires a new gesture.

**Web Audio (v0.1 SFX)** has the same class of constraint: create/resume `AudioContext` on `touchend`/`click`, not inside a later promise.

**v0.1 tip system designed for voice:**

Every allowed or rejected action appends a `RuleTip`:

```ts
{
  id: string;          // stable, replayable
  text: string;        // plain English, kid-friendly — this is the spoken string
  category: RuleCategory;
  outcome: 'allowed' | 'rejected';
  actionType: string;
  turn: number;
  player: 0 | 1;
}
```

History is stored on game state (`tips: RuleTip[]`) and in the local save. v0.2 only needs a speaker that reads `tip.text` and a replay control that re-speaks `tips[tips.length - 1]`. No engine change required.

## (e) TESTING MANDATE failure modes → concrete tests

| Failure mode | Why it shipped in real products | Concrete automated test |
| --- | --- | --- |
| Card selection during search/filter | PTCGL search UI made valid cards unselectable; bugs appeared on **repeat play** with accumulated state (fixed in 1.37.0 after long investigation). | `tests/search.test.ts`: play the filtered deck-search Item, assert only matching cards are legal `SEARCH_SELECT` targets, select a legal card, reject a non-matching card with no state mutation. Repeat search across many seeded games in `tests/simulation.test.ts`. |
| Stuck draw steps | Draw animation/state left the match hung; concede was the only escape. | Draw is a **pure state transition** at turn start (no half-drawn card). `tests/rules.test.ts` asserts hand+1 and deck-1. Simulations fail if a game exceeds the move budget (`tests/simulation.test.ts`). |
| Prize card counter drift | Prize UI and prize array diverged (stuck prize select, 1.44.0 notes). | Invariant after every action: `prizes.length === prizeCount` and conservation includes prize cards. KO takes **exactly one** prize (`tests/invariants` via simulation + `tests/rules.test.ts`). |
| Special-condition checkup vs Confusion | Poison/Burn/Asleep/Paralyzed must resolve in a fixed checkup order; Confusion is an **attack-time** coin flip. | `tests/checkup.test.ts`: stacked conditions resolve Poison → Burn → Asleep → Paralyzed → KO. Confusion does **not** tick at checkup; attacking while Confused flips a coin (`tests/rules.test.ts`). |
| Evolution clearing conditions, retaining damage | Easy to wipe damage or leave Poison on the evolved card. | `tests/evolution.test.ts`: evolve a Poisoned, damaged Active; conditions `[]`, damage unchanged, energy retained. |
| 60-card conservation | Silent leaks (lost prize, double-counted energy). | `assertInvariants` after **every** action: deck+hand+bench+active+attached+under-evolution+discard+prizes === 60; unique instance IDs. |
| Public-API-only bot testing | A bot that mutates state or peeks hidden info validates nothing. | Heuristic/random/adversarial bots call only `getLegalActions` / `applyAction` / `validateAction`. `tests/adversarial.test.ts` attempts illegal moves and asserts rejection + identical state. |
| Infinite-loop move budget | Turn logic that skips a seat never terminates. | Each simulation has `MOVE_BUDGET`. Exceeding it fails the test and logs the seed. |
| Repeat-play state collisions | Stale IDs/listeners after N games. | 300 starter + 250 procedural seeded matches in one process; UI smoke test plays, resets, and save/resumes. |

Required categories map as:

1. Unit — `tests/rules.test.ts`, `tests/checkup.test.ts`, `tests/evolution.test.ts`, `tests/search.test.ts`
2. Invariants — `src/ai/invariants.ts` invoked from simulation and unit flows
3. Full-match — `tests/simulation.test.ts` (≥500)
4. Adversarial — `tests/adversarial.test.ts`
5. UI smoke — `tests/ui.spec.ts` (Playwright)
6. iPad Safari — `tests/ipad.spec.ts` + manual checklist in `builds/pokemon/README.md`
7. Seed replay — `scripts/replay.ts`, `npm run replay -- <seed>`, `tests/replay.test.ts`

## (f) Recommendation, structure, milestones

**Reuse vs build:** build a custom pure-TypeScript engine. Do not vendor ryuu-play, PokTCG, deckgym-core, or ptcg-engine.

**Proposed structure (`builds/pokemon/` only):**

```
builds/pokemon/
  README.md
  docs/RESEARCH.md
  index.html
  package.json
  vite.config.ts
  vitest.config.ts
  playwright.config.ts
  tailwind.config.js
  postcss.config.js
  tsconfig.json
  src/
    main.ts
    style.css
    rules/          # pure TS engine, no DOM
    data/           # original TCGdex-shaped cards, decks, SVG art
    ui/             # north-south portrait UI
    ai/             # bots, invariants, simulate
    audio/          # Web Audio blips
    save/           # localStorage snapshot
  scripts/replay.ts
  tests/
```

**Milestones:**

- **v0.1 playable core (this build):** setup, full turn loop, checkup, original 20-card pool, two 60-card starters, north-south UI, tips, SFX, parent reset, pacing, local save, 500+ seeded tests.
- **v0.2 voice:** unlock `speechSynthesis` on first tap; speak `RuleTip.text`; replay last tip; keep mute independent of SFX.
- **v0.3 expanded card pool:** more original cards in the same TCGdex shape; still no official text/art unless licensing changes.

No spec ambiguity required `docs/AGENT-NOTES.md`. First-player cannot attack on turn 1 is standard PTCG and is implemented with a kid-friendly tip.
