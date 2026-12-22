# Learn Pokémon: the final build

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

Then: tap **1 Player** to play the computer, or **2 Players** and put the iPad flat between you. Both teams are already out, so the first move is to draw a card.
For names, other decks or a 6-Prize game, tap **Deal by hand**.

## Pick a computer opponent

Choose **Easy**, **Normal** or **Hard** on the home screen or in the solo Menu. The choice stays on this device and works with family decks. An announced move still plays as shown. The next decision uses the new level.

- **Easy** starts here. The computer skips Trainers and activated abilities, rests from attaching and attacking every other turn, and favors the first printed attack.
- **Normal** uses Trainers on alternate turns, attaches at most one Energy each turn and rests from attacking every third turn.
- **Hard** is the original computer. It considers the full set of legal moves every turn.

The walkthrough gives the same advice at every level. Two-player games are unchanged.

## Turn the iPad during play

Portrait stacks the Active, Bench, coach and hand in rows. Landscape places the Active in the middle with Prizes on the left and the deck and discard pile on the right. The Bench and hand sit next to each other along your edge. Rotate at any point to switch layouts without leaving the match. In two-player games the far side faces the other player. In solo games both sides face you.

## The walkthrough, for people who have never played

It starts switched on. Turn it off on the first screen or in the Menu.

- The coach names your next move and why it helps, and lights up the cards for it.
- **What can I do?** lists every kind of move: what helps now, what can wait, and why the rest is not possible yet.
- **Are you sure?** appears before you end your turn or attack with something useful left to do, and before a move you may regret. Go back, or do it anyway.
- The bar in the middle ticks off the same four steps every turn: Draw, Play cards, Energy, Attack or end.
- The computer says what it will do and why, lights up the card, then carries it over slowly. Rewind, Play/Pause and Forward sit beside its words: pause it, then tap Forward to go one message at a time, or Rewind to see a move again. Opening a card or the Menu also holds it up.
- Your hand is grouped into **Pokémon**, **Trainers** and **Energy**, with a label over each group. Drag a card along your hand to put it where you like; new cards join their own group.
- **Read aloud** (in the Menu, on by default) says the tips and the computer's words with the iPad's built-in voice, so it works offline. It starts after the first tap. Pick another voice in the Menu; on an iPad, downloading an Enhanced or Premium English voice (Settings → Accessibility → Spoken Content → Voices) may add better ones.
- **Ask** answers questions about the table (needs Wi-Fi). The button appears once the helper's server is set up: see [server/ask](server/ask/README.md).

## If the screen goes black

The game asks the iPad to stay awake and asks again on every tap. Home Screen copies need iPadOS 18.4 or later for that. A magnetic cover folded behind the iPad can also lock it, even mid-tap; try it with the cover off. The bottom line of the Menu says how often the screen went away and how long after your last tap.

## How it helps a seven-year-old

- Cards that can be played stand up with a gold edge. Everything else rests.
- With the walkthrough off, the coach still names one good next step, and **Hint** picks a move and lights it up.
- Every "no" says why: "You can only attach 1 Energy each turn."
- Drag, or tap a card and press the button that says what it does.
- **Undo** fixes a slipped finger, unless a card was drawn or a coin was flipped.
- **Extra help** is set per player: bigger words and slower tips for one, brisk for the other.
- **Menu > Start over** resets, and asks first. Closing the page saves the match.

If there is no sound, check the iPad's silent switch and volume.

## The decks

Team Sun and Team Sea open the first match. Tap **Shuffle teams** for two different decks. Thunder Garden and Steam Springs feature two-stage evolutions. Ember Grove can heal or spend Energy for a heavy hit. Storm Bay draws cards and can damage the Bench.

Quick starts find a playable opening for each side and put two cards out. **Deal by hand** gives you a regular shuffled opening with mulligans and lets you choose your Active and Bench.

Tap **Add our cards** on the home screen and choose your private pack once per browser. Keep a copy of the file for other devices. Online refreshes fetch the game again and keep a copy for offline play. They leave local matches and imported cards alone.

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
| `src/data` | 51 original cards and 6 decks, in TCGdex's field names |
| `src/learn` | Tips, the coach, the walkthrough (`guide.ts`), Hint, the quick start, and the empty socket for a voice (`speech.ts`) |
| `src/ai` | Bots, the rule-breaking bot, the match simulator |
| `src/ui` | The table, dragging, original artwork, sound |
| `tests` | `unit`, `sim`, `e2e`, and [the iPad checklist](tests/IPAD-CHECKLIST.md) |

`index.html`, `sw.js`, `manifest.webmanifest` and the icons in this folder are built files. Edit `src`, then build.
