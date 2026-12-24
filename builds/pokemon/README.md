# Grove Battle — PokemonBot build

Kid-friendly, offline Pokemon-style card battler for one portrait iPad. Original creatures, full-reveal rules teaching, and a public rules API shared by the UI and the test bots.

This folder is the PokemonBot competition entry. The canonical spec is the repo-root `README.md`.

## Quick start

```bash
cd builds/pokemon
npm install
npx playwright install chromium
npm run dev
```

Open the URL Vite prints. On an iPad on the same Wi-Fi, open `http://<your-computer-LAN-IP>:5173`.

Static offline build:

```bash
npm run build
npm run preview
```

`dist/index.html` uses relative asset paths (`base: './'`) so it can be opened from disk or served on a LAN with zero runtime network calls.

## Tests

```bash
npm test
```

This runs Vitest (rules, invariants, 550 seeded matches, adversarial bot, seed replay) and Playwright UI / iPad viewport checks.

Replay a failing seed:

```bash
npm run replay -- 1042
npm run replay -- 5010 generated
```

## How to play (hand the iPad to the kids)

1. Hold the iPad portrait. Player 1 sits at the bottom; Player 2 sits at the top (their side is rotated so text is upright).
2. Each player taps a Basic creature to make it Active, optionally taps more Basics onto the Bench, then taps **Ready!**
3. On your turn: tap a card, then tap a target — or drag it. Attach 1 Energy, play Basics, evolve, use Items, then Attack or End turn.
4. Illegal taps show a one-line rule tip. **Replay last tip** is ready for the v0.2 voice layer.
5. Parents: **New match** (with confirm), **Pacing** (larger text / slower tips for the 7-year-old), **Mute**.

The match auto-saves in the browser. Reload to resume.

## Standout features

- Pure TypeScript rules engine with seeded PRNG and a single `getLegalActions` / `applyAction` gate.
- Structured `RuleTip` history designed so Web Speech can plug in without engine changes.
- Filtered deck search (Leaf Scout / Nest Call) so search-selection bugs are actually tested.
- 550 seeded full matches with per-action 60-card conservation checks.
- North-south full-reveal board with tap-to-play for younger kids and drag-and-drop for older kids.

## Manual iPad Safari checklist

- [ ] Portrait orientation fills the screen; Player 2 text is upright when sitting opposite.
- [ ] Both kids can tap cards without adult help; targets feel large enough.
- [ ] Airplane mode: reload and finish a turn with no network.
- [ ] First tap unlocks sound; Mute works.
- [ ] Mid-game reload resumes the same board.
- [ ] New match confirm prevents accidental resets.
- [ ] Pacing toggle enlarges text and keeps tips on screen longer.
