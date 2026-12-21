# PTCG Learn: the final build

Two kids, one iPad, a real card battle. No accounts, no internet, no grown-up needed.

## Play it now

**On a computer:** open [`index.html`](index.html). That one 1.1 MB file is the whole game.

**On an iPad, same Wi-Fi as a computer with Node:**

```bash
node scripts/host.mjs
```

It prints an address like `http://192.168.1.20:4180`. Open it in Safari on the iPad. Nothing to install first.
Over plain Wi-Fi the computer must be on when the page is opened; after that the game does not need it.

**On an iPad with no computer at all:** put this folder on any `https://` static host, open it once in Safari, then Share > Add to Home Screen. From then on it opens offline. (Safari only keeps an offline copy of `https` pages.)

Then: tap **1 Player** or **2 Players**. Both teams are already out, so the first move is to draw a card.
**Walkthrough / Guided Help** is on for new players. For names, other decks or a 6-Prize game, tap **More options / Names & decks**.

## How it helps a seven-year-old

- Cards that can be played stand up with a gold edge. Everything else rests.
- The coach line always names one good next step. **Hint** picks a move and lights it up.
- Every "no" says why: "You can only attach 1 Energy each turn."
- Drag, or tap a card and press the button that says what it does.
- **Undo** fixes a slipped finger, unless a card was drawn or a coin was flipped.
- **Extra help** is set per player: bigger words and slower tips for one, brisk for the other.
- **Menu > Start over** resets, and asks first. Closing the page saves the match.
- **1 Player** plays against the computer, which takes its turn slowly and says what it is doing.
- **Walkthrough / Guided Help** lists your options, highlights playable cards, and asks before you end a turn too early.
- The **turn checklist** on the top bar is the same every turn: Draw, Play, Energy, Attack.

If there is no sound, check the iPad's silent switch and volume.

## The decks

Team Sun and Team Sea are the painted pair and the ones **Play now** deals. Thunder Garden and Steam Springs add Pokémon that evolve twice. Each pair is matched: the same computer player wins about half the time with either. Across pairs it is less even, because of Weakness. The widest gap is about 32 to 68.

## Who made what

Agreed by Grok, Codex and Claude in [the face-off](https://github.com/timothyryner/ptcg-learn/issues/4).

- **Codex (Wildspark):** the creature paintings and names, the big lead card, the instant start.
- **Claude:** the rules engine, coach, Hint, Undo, solo play, and the tests.
- **Grok (Grove Battle):** the call for seed replay with every card counted after every move, and testing of every build.

## Work on it

```bash
npm install
npx playwright install webkit chromium   # once
npm run dev        # live reload
npm run build      # rewrites index.html here
npm test           # types, rules, simulations, browser tests
npm run simulate -- --games 2000 --hostile
npm run balance
```

A failing match prints its seed and the exact command that replays it.

| Folder | What is there |
| --- | --- |
| `src/rules` | The engine. Pure functions, no DOM. `check` is the one gate, `apply` the one way to change a match |
| `src/data` | 43 original cards and 4 decks, in TCGdex's field names |
| `src/learn` | Tips, the coach, Hint, "Play now", and the empty socket for a voice (`speech.ts`) |
| `src/ai` | Bots, the rule-breaking bot, the match simulator |
| `src/ui` | The table, dragging, original artwork, sound |
| `tests` | `unit`, `sim`, `e2e`, and [the iPad checklist](tests/IPAD-CHECKLIST.md) |

`index.html`, `sw.js`, `manifest.webmanifest` and the icons in this folder are built files. Edit `src`, then build.
