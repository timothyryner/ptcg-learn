// npm run balance    Are the two starter decks fair? Same bot on both sides, both seats, both game lengths.
import { smartBot } from '../src/ai/bot';
import { DECKS, expandDeck } from '../src/data';
import { actorOf, apply, createGame } from '../src/rules/engine';
import type { PlayerId } from '../src/rules/types';

const N = Number(process.argv[2] ?? 1500);
for (const prizes of [3, 6]) {
  let a = 0, first = 0, ties = 0, turns = 0, decided = 0;
  const ends: Record<string, number> = {};
  for (let i = 0; i < N; i++) {
    const seatA = (i % 2) as PlayerId;
    const lists = seatA === 0 ? [DECKS[0], DECKS[1]] : [DECKS[1], DECKS[0]];
    let { state } = createGame({ seed: 7000 + i, decks: [expandDeck(lists[0]), expandDeck(lists[1])], prizes, first: ((i >> 1) % 2) as PlayerId });
    for (let n = 0; state.phase !== 'over' && n < 3000; n++) {
      const p = actorOf(state);
      const r = apply(state, p, smartBot(state, { rng: 1 }));
      if (!r.ok) throw new Error(r.rejection.message);
      state = r.state;
    }
    turns += state.turn;
    ends[state.winReason!] = (ends[state.winReason!] ?? 0) + 1;
    if (state.winner === null) { ties++; continue; }
    decided++;
    if (state.winner === seatA) a++;
    if (state.winner === state.first) first++;
  }
  console.log(`${prizes} prizes: ${DECKS[0].name} wins ${(100 * a / decided).toFixed(1)}%, first player wins ${(100 * first / decided).toFixed(1)}%, ties ${ties}, average ${(turns / N).toFixed(1)} turns`, ends);
}
