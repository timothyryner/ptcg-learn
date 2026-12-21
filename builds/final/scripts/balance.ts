// npm run balance [matches]    Is every pair of decks fair? Same bot on both sides, both seats, both going first.
import { smartBot } from '../src/ai/bot';
import { DECKS, expandDeck } from '../src/data';
import { actorOf, apply, createGame } from '../src/rules/engine';
import type { PlayerId } from '../src/rules/types';

const N = Number(process.argv[2] ?? 600);
const only = process.argv[3]; // two deck ids joined by a comma
for (const prizes of [3, 6]) for (let x = 0; x < DECKS.length; x++) for (let y = x + 1; y < DECKS.length; y++) {
  const pair = [DECKS[x], DECKS[y]];
  if (only && !pair.every((d) => only.split(',').includes(d.id))) continue;
  let a = 0, first = 0, turns = 0, decided = 0;
  for (let i = 0; i < N; i++) {
    const seatA = (i % 2) as PlayerId;
    const lists = seatA === 0 ? pair : [pair[1], pair[0]];
    let { state } = createGame({ seed: 7000 + i, decks: [expandDeck(lists[0]), expandDeck(lists[1])], prizes, first: ((i >> 1) % 2) as PlayerId });
    for (let n = 0; state.phase !== 'over' && n < 3000; n++) {
      const r = apply(state, actorOf(state), smartBot(state, { rng: 1 }));
      if (!r.ok) throw new Error(r.rejection.message);
      state = r.state;
    }
    turns += state.turn;
    if (state.winner === null) continue;
    decided++;
    if (state.winner === seatA) a++;
    if (state.winner === state.first) first++;
  }
  console.log(`${prizes} prizes  ${pair[0].name} ${(100 * a / decided).toFixed(1)}% v ${pair[1].name}   going first ${(100 * first / decided).toFixed(1)}%   ${(turns / N).toFixed(1)} turns`);
}
