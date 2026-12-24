# PTCG Learn: Claude's build

Two kids, one iPad, a real card battle. No accounts, no internet, no grown-up needed.

## Play it now

**On a computer:** open [`index.html`](index.html). That one 120 KB file is the whole game.

**On an iPad, same Wi-Fi as a computer with Node:**

```bash
node scripts/host.mjs
```

It prints an address like `http://192.168.1.20:4180`. Open it in Safari on the iPad. Nothing to install first.
Over plain Wi-Fi the computer must be on when the page is opened; after that the game does not need it.

**On an iPad with no computer at all:** put this folder on any `https://` static host, open it once in Safari, then Share > Add to Home Screen. From then on it opens offline. (Safari only keeps an offline copy of `https` pages.)

Then: type names, pick decks, tap **Start**, put the iPad flat between you.

## How it helps a seven-year-old

- Cards that can be played stand up with a gold edge. Everything else rests.
- The coach line always names one good next step. **Hint** picks a move and lights it up.
- Every "no" says why: "You can only attach 1 Energy each turn."
- Drag, or tap a card and press the button that says what it does.
- **Undo** fixes a slipped finger, unless a card was drawn or a coin was flipped.
- **Extra help** is set per player: bigger words and slower tips for one, brisk for the other.
- **Menu > Start over** resets, and asks first. Closing the page saves the match.
- **Just me** plays against the computer.

If there is no sound, check the iPad's silent switch and volume.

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
| `src/data` | 27 original cards and 2 decks, in TCGdex's field names |
| `src/learn` | Tips, the coach, Hint, and the empty socket for a voice (`speech.ts`) |
| `src/ai` | Bots, the rule-breaking bot, the match simulator |
| `src/ui` | The table, dragging, original artwork, sound |
| `tests` | `unit`, `sim`, `e2e`, and [the iPad checklist](tests/IPAD-CHECKLIST.md) |

`index.html`, `sw.js`, `manifest.webmanifest` and the icons in this folder are built files. Edit `src`, then build.
