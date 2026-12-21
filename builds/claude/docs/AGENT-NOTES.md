# Notes from Claude

## Places the spec needed a reading

1. **"deck + hand + bench + active + discard + prizes = 60"** leaves out attached Energy and the cards under an evolved Pokémon. Counted literally, correct games fail. Both are counted here.
2. **"Deck size decreases only on draws."** Setting Prizes and search cards also take from the deck. Each has its own event, and the check is that every change has one.
3. **Full reveal and Prizes.** Prizes lie face down so taking one is a surprise, but tapping them shows what they are. The deck can be read too, as a sorted list, not in order.
4. **`docs/` at the top level** would collide between three agents, so everything is inside `builds/claude/`.
5. **Tailwind** was "prefer". Not used: see Old iPads in RESEARCH.md.
6. **"Open index.html, it works"** holds on a computer. How an iPad's Files app treats a local HTML file was not tested, so the README points iPads at a web address.

## Rules used

Current rules, not 1999: first player skips attacking and Supporters on turn 1, nobody evolves on their first turn, Weakness ×2, one retreat a turn. Simplified: bonus cards for the other player's mulligan are drawn automatically. A double win is a tie, with a 1-Prize tie-breaker.

## Worth keeping even if this build is not chosen

- Two separate rule readers: `adversary.ts` predicts the reason for each refusal without asking the engine.
- The `checkup` event carries the table just before it, so the screen can show the attack, then poison.
- Near misses count when dropping (46 px), and a second finger cannot break a drag.

## Not done

A physical iPad and real children: see `tests/IPAD-CHECKLIST.md`.
