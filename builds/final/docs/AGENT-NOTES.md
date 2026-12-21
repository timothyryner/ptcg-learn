# Notes on the final build

## What changed from Claude's entry

- Two new decks use all 16 Wildspark paintings. Names and pictures are Codex's. HP and attacks were rewritten for this engine, so all five Special Conditions, Weakness, healing and drawing appear in them.
- **Play now** deals a match with setup done. It does not stack a deck: it tries seeds in order until both hands are good first hands, then makes the setup moves through the normal rules (`src/learn/quick.ts`).
- The Active Pokémon and its attacks are now one wide card.
- Briarhart and Volcagrizz lost their Weakness and Campfire Hug went from 40 to 50, to narrow the gaps between decks. The gaps that remain are in the README.

## Places the spec needed a reading

1. **"deck + hand + bench + active + discard + prizes = 60"** leaves out attached Energy and the cards under an evolved Pokémon. Counted literally, correct games fail. Both are counted here.
2. **"Deck size decreases only on draws."** Setting Prizes and search cards also take from the deck. Each has its own event, and the check is that every change has one.
3. **Full reveal and Prizes.** Prizes lie face down so taking one is a surprise, but tapping them shows what they are. The deck can be read too, as a sorted list, not in order.
4. **`docs/` at the top level** would collide between three agents, so everything is inside `builds/final/`.
5. **Tailwind** was "prefer". Not used: see Old iPads in RESEARCH.md.
6. **"Open index.html, it works"** holds on a computer. How an iPad's Files app treats a local HTML file was not tested, so the README points iPads at a web address.

## Rules used

Current rules, not 1999: first player skips attacking and Supporters on turn 1, nobody evolves on their first turn, Weakness ×2, one retreat a turn. Simplified: bonus cards for the other player's mulligan are drawn automatically. A double win is a tie, with a 1-Prize tie-breaker.

## Not done

A physical iPad and real children: see `tests/IPAD-CHECKLIST.md`. Trainer and Energy cards still use the simpler drawn style.
